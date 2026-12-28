import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { buildHreflangAlternates, type AppLocale } from "@/i18n/routing";
import { getCurrentUser } from "@/lib/auth";
import { FREE_MAX_PRIVATE_RECIPES } from "@/lib/constants";
import { getPrivateAccountDetails } from "@/lib/profile-data";
import {
  getDefaultBillingCurrency,
  getStripePriceId,
  isStripeCheckoutConfiguredFor,
} from "@/lib/pricing-plans";
import { resolveProPricingFromStripe } from "@/lib/stripe";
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

  const [resolvedPricing, accountResult] = await Promise.all([
    resolveProPricingFromStripe(currency),
    user ? getPrivateAccountDetails(user.id) : Promise.resolve(null),
  ]);

  let currentPlan: "FREE" | "PRO" | null = user ? user.plan : null;
  let hasStripeCustomer = false;

  if (accountResult?.status.ready && accountResult.account) {
    currentPlan = accountResult.account.plan;
    hasStripeCustomer = accountResult.account.hasStripeCustomer;
  }

  const stripeConfiguredByCycle = {
    monthly: isStripeCheckoutConfiguredFor(currency, "monthly"),
    yearly: isStripeCheckoutConfiguredFor(currency, "yearly"),
  };

  const priceIdsByCycle = {
    monthly: getStripePriceId(currency, "monthly"),
    yearly: getStripePriceId(currency, "yearly"),
  };

  return (
    <PricingPlansClient
      pricing={resolvedPricing}
      isAuthenticated={Boolean(user)}
      currentPlan={currentPlan}
      hasStripeCustomer={hasStripeCustomer}
      stripeConfiguredByCycle={stripeConfiguredByCycle}
      priceIdsByCycle={priceIdsByCycle}
      checkoutState={checkoutState}
      freeMaxPrivateRecipes={FREE_MAX_PRIVATE_RECIPES}
    />
  );
}
