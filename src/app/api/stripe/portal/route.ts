import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildLocalizedPath, normalizeAppLocale } from "@/i18n/routing";
import {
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
      locale?: string;
    };
    const locale = normalizeAppLocale(body.locale ?? user.locale, "pt");

    if (!isStripeConfigured()) {
      return NextResponse.json(
        {
          code: "STRIPE_NOT_CONFIGURED",
          error:
            locale === "pt"
              ? "O portal de cobrança ainda não está ativado neste ambiente."
              : "The billing portal is not enabled in this environment yet.",
        },
        { status: 503 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { stripeCustomerId: true },
    });

    if (!dbUser?.stripeCustomerId) {
      return NextResponse.json(
        {
          code: "NO_STRIPE_CUSTOMER",
          error:
            locale === "pt"
              ? "Nenhuma assinatura Stripe vinculada a esta conta."
              : "No Stripe subscription is linked to this account.",
        },
        { status: 400 }
      );
    }

    const origin = resolveBaseAppUrl(request.nextUrl.origin);
    const returnUrl = `${origin}${buildLocalizedPath(locale, "/conta")}`;

    const stripeClient = requireStripe();
    const session = await stripeClient.billingPortal.sessions.create({
      customer: dbUser.stripeCustomerId,
      return_url: returnUrl,
      locale: locale === "pt" ? "pt-BR" : "en",
    });

    return NextResponse.json({ url: session.url });
  } catch (err) {
    console.error("[stripe/portal] failed:", err);
    return NextResponse.json(
      { error: "Could not open Stripe billing portal." },
      { status: 500 }
    );
  }
}
