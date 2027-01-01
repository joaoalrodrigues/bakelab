import type { AppLocale } from "@/i18n/routing";
import { formatLocalizedCurrency } from "./locale-format";
import type { UserPlan } from "@/lib/constants";

export type BillingCycle = "monthly" | "yearly";
export type BillingCurrency = "BRL" | "EUR";

export const PRO_TRIAL_DAYS = 14;
export const YEARLY_SAVINGS_PCT = 17;

export const PRO_PRICING: Record<
  BillingCurrency,
  {
    currency: BillingCurrency;
    intlLocale: string;
    monthlyAmount: number;
    yearlyAmount: number;
    yearlyMonthlyEquivalent: number;
    envKeys: Record<BillingCycle, string>;
  }
> = {
  BRL: {
    currency: "BRL",
    intlLocale: "pt-BR",
    monthlyAmount: 29,
    yearlyAmount: 290,
    yearlyMonthlyEquivalent: 24.17,
    envKeys: {
      monthly: "STRIPE_PRICE_BRL_MONTHLY",
      yearly: "STRIPE_PRICE_BRL_YEARLY",
    },
  },
  EUR: {
    currency: "EUR",
    intlLocale: "en-IE",
    monthlyAmount: 9,
    yearlyAmount: 90,
    yearlyMonthlyEquivalent: 7.5,
    envKeys: {
      monthly: "STRIPE_PRICE_EUR_MONTHLY",
      yearly: "STRIPE_PRICE_EUR_YEARLY",
    },
  },
};

export interface ResolvedProPricing {
  currency: BillingCurrency;
  monthlyAmount: number;
  yearlyAmount: number;
  yearlyMonthlyEquivalent: number;
  yearlySavingsPct: number;
  source: "stripe" | "fallback";
}

export function computeYearlySavingsPct(
  monthlyAmount: number,
  yearlyAmount: number
): number {
  const annualAtMonthlyRate = monthlyAmount * 12;
  if (
    !Number.isFinite(annualAtMonthlyRate) ||
    annualAtMonthlyRate <= 0 ||
    !Number.isFinite(yearlyAmount) ||
    yearlyAmount <= 0
  ) {
    return 0;
  }
  const pct = ((annualAtMonthlyRate - yearlyAmount) / annualAtMonthlyRate) * 100;
  return Math.max(0, Math.round(pct));
}

export function getFallbackProPricing(
  currency: BillingCurrency
): ResolvedProPricing {
  const base = PRO_PRICING[currency];
  return {
    currency,
    monthlyAmount: base.monthlyAmount,
    yearlyAmount: base.yearlyAmount,
    yearlyMonthlyEquivalent: base.yearlyMonthlyEquivalent,
    yearlySavingsPct: computeYearlySavingsPct(
      base.monthlyAmount,
      base.yearlyAmount
    ),
    source: "fallback",
  };
}

export function getDefaultBillingCurrency(locale: AppLocale): BillingCurrency {
  return locale === "pt" ? "BRL" : "EUR";
}

export function normalizeBillingCycle(value?: string | null): BillingCycle {
  return value === "yearly" ? "yearly" : "monthly";
}

export function normalizeBillingCurrency(
  value?: string | null,
  fallbackLocale: AppLocale = "en"
): BillingCurrency {
  if (value === "BRL" || value === "EUR") {
    return value;
  }
  return getDefaultBillingCurrency(fallbackLocale);
}

export function formatPlanPrice(
  amount: number,
  currency: BillingCurrency,
  options?: { showDecimals?: boolean; locale?: AppLocale | string | null }
): string {
  const { intlLocale } = PRO_PRICING[currency];
  const hasFraction = Math.abs(amount - Math.round(amount)) > 0.001;
  const fractionDigits = options?.showDecimals ?? hasFraction ? 2 : 0;
  return formatLocalizedCurrency(amount, currency, options?.locale ?? intlLocale, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export function getStripePriceId(
  currency: BillingCurrency,
  cycle: BillingCycle,
  env: Record<string, string | undefined> = process.env
): string | null {
  const key = PRO_PRICING[currency].envKeys[cycle];
  const raw = env[key]?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function getAllowedStripePriceIds(
  env: Record<string, string | undefined> = process.env
): string[] {
  const ids: string[] = [];
  for (const currency of ["BRL", "EUR"] as const) {
    for (const cycle of ["monthly", "yearly"] as const) {
      const id = getStripePriceId(currency, cycle, env);
      if (id) ids.push(id);
    }
  }
  return ids;
}

export function isStripeCheckoutConfiguredFor(
  currency: BillingCurrency,
  cycle: BillingCycle,
  env: Record<string, string | undefined> = process.env
): boolean {
  const secretKey = env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return false;
  return getStripePriceId(currency, cycle, env) !== null;
}

/**
 * Maps Stripe subscription status to FornoLab internal plan.
 * Keeps PRO access during `past_due` so Stripe Smart Retries can recover payment
 * without cutting off active bakers mid-batch.
 */
export function resolvePlanFromSubscriptionStatus(
  status?: string | null
): UserPlan {
  if (!status) return "FREE";
  const normalized = status.trim().toLowerCase();
  if (
    normalized === "trialing" ||
    normalized === "active" ||
    normalized === "past_due"
  ) {
    return "PRO";
  }
  return "FREE";
}
