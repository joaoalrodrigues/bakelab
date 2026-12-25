import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildLocalizedPath, normalizeAppLocale } from "@/i18n/routing";
import {
  getStripePriceId,
  normalizeBillingCurrency,
  normalizeBillingCycle,
  PRO_TRIAL_DAYS,
} from "@/lib/pricing-plans";
import {
  createOrGetStripeCustomer,
  createStripeCheckoutSession,
  isStripeConfigured,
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

    const priceId = getStripePriceId(currency, cycle);
    if (!priceId) {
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

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        name: true,
        stripeCustomerId: true,
        stripeSubscriptionId: true,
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
    const successUrl = `${origin}${buildLocalizedPath(
      locale,
      "/planos?checkout=success"
    )}`;
    const cancelUrl = `${origin}${buildLocalizedPath(
      locale,
      "/planos?checkout=canceled"
    )}`;

    // Grant 14-day trial only if the user hasn't had a Stripe subscription before.
    const trialDays = dbUser.stripeSubscriptionId ? 0 : PRO_TRIAL_DAYS;

    const session = await createStripeCheckoutSession({
      customerId,
      priceId,
      userId: dbUser.id,
      locale,
      successUrl,
      cancelUrl,
      trialDays,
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
