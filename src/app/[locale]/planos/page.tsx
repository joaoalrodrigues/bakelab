import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { FREE_MAX_PRIVATE_RECIPES } from "@/lib/constants";
import { getPrivateAccountDetails } from "@/lib/profile-data";
import {
  getDefaultBillingCurrency,
  isStripeCheckoutConfiguredFor,
} from "@/lib/pricing-plans";
import { PricingPlansClient } from "@/components/PricingPlansClient";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: AppLocale }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "pricing" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
    alternates: buildHreflangAlternates("/planos"),
  };
}

interface PricingPageProps {
  params: Promise<{ locale: AppLocale }>;
  searchParams: Promise<{ checkout?: string }>;
}

export default async function PricingPage({
  params,
  searchParams,
}: PricingPageProps) {
  const [{ locale }, { checkout }, user] = await Promise.all([
    params,
    searchParams,
    getCurrentUser(),
  ]);

  const currency = getDefaultBillingCurrency(locale);
  const checkoutState =
    checkout === "success" || checkout === "canceled" ? checkout : null;

  let currentPlan: "FREE" | "PRO" | null = null;
  let hasStripeCustomer = false;

  if (user) {
    currentPlan = user.plan;
    const { status, account } = await getPrivateAccountDetails(user.id);
    if (status.ready && account) {
      currentPlan = account.plan;
      hasStripeCustomer = account.hasStripeCustomer;
    }
  }

  const stripeConfiguredByCycle = {
    monthly: isStripeCheckoutConfiguredFor(currency, "monthly"),
    yearly: isStripeCheckoutConfiguredFor(currency, "yearly"),
  };

  return (
    <PricingPlansClient
      currency={currency}
      isAuthenticated={Boolean(user)}
      currentPlan={currentPlan}
      hasStripeCustomer={hasStripeCustomer}
      stripeConfiguredByCycle={stripeConfiguredByCycle}
      checkoutState={checkoutState}
      freeMaxPrivateRecipes={FREE_MAX_PRIVATE_RECIPES}
    />
  );
}
