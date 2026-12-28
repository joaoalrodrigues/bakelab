import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildLocalizedPath, normalizeAppLocale } from "@/i18n/routing";
import {
  getAllowedStripePriceIds,
  getStripePriceId,
  normalizeBillingCurrency,
  normalizeBillingCycle,
  PRO_TRIAL_DAYS,
} from "@/lib/pricing-plans";
import {
  createOrGetStripeCustomer,
  isStripeConfigured,
  requireStripe,
  resolveBaseAppUrl,
} from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      priceId?: string;
      cycle?: string;
      currency?: string;
      locale?: string;
    };

    const locale = normalizeAppLocale(body.locale ?? user.locale, "pt");
    const cycle = normalizeBillingCycle(body.cycle);
    const currency = normalizeBillingCurrency(body.currency, locale);

    if (!isStripeConfigured()) {
      return NextResponse.json(
        {
          code: "STRIPE_NOT_CONFIGURED",
          error:
            locale === "pt"
              ? "Os pagamentos online ainda não estão ativados neste ambiente."
              : "Online payments are not enabled in this environment yet.",
        },
        { status: 503 }
      );
    }

    const requestedPriceId = body.priceId?.trim() || null;
    const allowedPriceIds = getAllowedStripePriceIds();
    const resolvedPriceId =
      requestedPriceId ?? getStripePriceId(currency, cycle);

    if (!resolvedPriceId) {
      return NextResponse.json(
        {
          code: "STRIPE_PRICE_NOT_CONFIGURED",
          error:
            locale === "pt"
              ? `O preço Stripe para ${currency} (${cycle === "yearly" ? "anual" : "mensal"}) ainda não está configurado.`
              : `The Stripe price for ${currency} (${cycle}) is not configured yet.`,
        },
        { status: 503 }
      );
    }

    if (
      requestedPriceId &&
      allowedPriceIds.length > 0 &&
      !allowedPriceIds.includes(requestedPriceId)
    ) {
      return NextResponse.json(
        {
          code: "INVALID_PRICE_ID",
          error:
            locale === "pt"
              ? "Plano selecionado inválido."
              : "Invalid plan price selected.",
        },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        name: true,
        stripeCustomerId: true,
        hasUsedTrial: true,
      },
    });

    if (!dbUser) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const customerId = await createOrGetStripeCustomer({
      existingCustomerId: dbUser.stripeCustomerId,
      userId: dbUser.id,
      email: dbUser.email,
      name: dbUser.name,
    });

    if (!dbUser.stripeCustomerId) {
      await prisma.user.update({
        where: { id: dbUser.id },
        data: { stripeCustomerId: customerId },
      });
    }

    const origin = resolveBaseAppUrl(request.nextUrl.origin);
    // Keep `{CHECKOUT_SESSION_ID}` literal (not URL-encoded) so Stripe replaces it.
    const successUrl = `${origin}${buildLocalizedPath(
      locale,
      "/planos?checkout=success"
    )}&session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${origin}${buildLocalizedPath(
      locale,
      "/planos?checkout=canceled"
    )}`;

    const stripeClient = requireStripe();
    const session = await stripeClient.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      line_items: [{ price: resolvedPriceId, quantity: 1 }],
      metadata: { userId: dbUser.id },
      client_reference_id: dbUser.id,
      allow_promotion_codes: true,
      locale: locale === "pt" ? "pt-BR" : "en",
      success_url: successUrl,
      cancel_url: cancelUrl,
      subscription_data: {
        metadata: { userId: dbUser.id },
        ...(!dbUser.hasUsedTrial ? { trial_period_days: PRO_TRIAL_DAYS } : {}),
      },
    });

    if (!session.url) {
      throw new Error("Stripe did not return a checkout URL.");
    }

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("[stripe/checkout] failed:", err);
    return NextResponse.json(
      { error: "Could not start Stripe checkout session." },
      { status: 500 }
    );
  }
}
