import Stripe from "stripe";
import {
  computeYearlySavingsPct,
  getFallbackProPricing,
  getStripePriceId,
  resolvePlanFromSubscriptionStatus,
  type BillingCurrency,
  type ResolvedProPricing,
} from "@/lib/pricing-plans";

const STRIPE_PRICE_CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

const secretKey = process.env.STRIPE_SECRET_KEY?.trim();

/**
 * Shared Stripe SDK instance initialized from `process.env.STRIPE_SECRET_KEY`.
 * Evaluates to `null` when the key is absent (e.g., local builds without Stripe).
 */
export const stripe: Stripe | null = secretKey ? new Stripe(secretKey) : null;

export function isStripeConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(env.STRIPE_SECRET_KEY?.trim());
}

export function requireStripe(): Stripe {
  const envKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!envKey) {
    throw new Error("STRIPE_NOT_CONFIGURED");
  }
  if (stripe && envKey === secretKey) {
    return stripe;
  }
  return new Stripe(envKey);
}

export function getStripeWebhookSecret(
  env: Record<string, string | undefined> = process.env
): string | null {
  const raw = env.STRIPE_WEBHOOK_SECRET?.trim();
  return raw && raw.length > 0 ? raw : null;
}

export function resolveBaseAppUrl(
  fallbackOrigin: string,
  env: Record<string, string | undefined> = process.env
): string {
  const candidates = [
    env.APP_URL,
    env.NEXT_PUBLIC_APP_URL,
    env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//i, "")}`
      : undefined,
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid env URL
    }
  }

  return fallbackOrigin;
}

export async function createOrGetStripeCustomer(input: {
  existingCustomerId?: string | null;
  userId: string;
  email: string;
  name: string;
}): Promise<string> {
  if (input.existingCustomerId?.trim()) {
    return input.existingCustomerId.trim();
  }

  const client = requireStripe();
  const customer = await client.customers.create({
    email: input.email,
    name: input.name,
    metadata: { userId: input.userId },
  });
  return customer.id;
}

const priceCache = new Map<
  string,
  { value: ResolvedProPricing; expiresAt: number }
>();

/**
 * Fetches live recurring prices from Stripe (cached in-memory for 1 hour) and
 * falls back cleanly to `pricing-plans.ts` defaults if Stripe is unconfigured
 * or unavailable.
 */
export async function resolveProPricingFromStripe(
  currency: BillingCurrency,
  env: Record<string, string | undefined> = process.env
): Promise<ResolvedProPricing> {
  const monthlyPriceId = getStripePriceId(currency, "monthly", env);
  const yearlyPriceId = getStripePriceId(currency, "yearly", env);

  if (!isStripeConfigured(env) || !monthlyPriceId || !yearlyPriceId) {
    return getFallbackProPricing(currency);
  }

  const cacheKey = `${currency}:${monthlyPriceId}:${yearlyPriceId}`;
  const cached = priceCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  try {
    const client = requireStripe();
    const [monthly, yearly] = await Promise.all([
      client.prices.retrieve(monthlyPriceId),
      client.prices.retrieve(yearlyPriceId),
    ]);

    const currencyMismatch =
      monthly.currency.toUpperCase() !== currency ||
      yearly.currency.toUpperCase() !== currency;

    if (
      currencyMismatch ||
      typeof monthly.unit_amount !== "number" ||
      typeof yearly.unit_amount !== "number" ||
      monthly.unit_amount <= 0 ||
      yearly.unit_amount <= 0
    ) {
      console.warn(
        `[stripe] unexpected price payload for ${currency}; using fallback pricing`
      );
      return getFallbackProPricing(currency);
    }

    const monthlyAmount = monthly.unit_amount / 100;
    const yearlyAmount = yearly.unit_amount / 100;

    const resolved: ResolvedProPricing = {
      currency,
      monthlyAmount,
      yearlyAmount,
      yearlyMonthlyEquivalent: Number((yearlyAmount / 12).toFixed(2)),
      yearlySavingsPct: computeYearlySavingsPct(monthlyAmount, yearlyAmount),
      source: "stripe",
    };

    priceCache.set(cacheKey, {
      value: resolved,
      expiresAt: Date.now() + STRIPE_PRICE_CACHE_TTL_MS,
    });

    return resolved;
  } catch (err) {
    console.warn(`[stripe] failed to fetch ${currency} prices:`, err);
    return getFallbackProPricing(currency);
  }
}

export interface SubscriptionSyncFields {
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  stripePriceId: string | null;
  subscriptionStatus: string;
  plan: "FREE" | "PRO";
  stripeCurrentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  trialEndsAt: Date | null;
  markTrialUsed: boolean;
  metadataUserId: string | null;
}

export function extractSubscriptionSyncFields(
  subscription: Stripe.Subscription
): SubscriptionSyncFields {
  const firstItem = subscription.items?.data?.[0];
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;

  // Stripe v18+ moved `current_period_end` onto SubscriptionItem; also check
  // legacy top-level field defensively for older webhook API versions.
  const legacyPeriodEnd = (
    subscription as unknown as { current_period_end?: number | null }
  ).current_period_end;
  const periodEndSec = firstItem?.current_period_end ?? legacyPeriodEnd ?? null;
  const trialEndSec = subscription.trial_end ?? null;
  const status = subscription.status;

  return {
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscription.id,
    stripePriceId: firstItem?.price?.id ?? null,
    subscriptionStatus: status,
    plan: resolvePlanFromSubscriptionStatus(status),
    stripeCurrentPeriodEnd:
      typeof periodEndSec === "number" && Number.isFinite(periodEndSec)
        ? new Date(periodEndSec * 1000)
        : null,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
    trialEndsAt:
      typeof trialEndSec === "number" && Number.isFinite(trialEndSec)
        ? new Date(trialEndSec * 1000)
        : null,
    markTrialUsed: status === "active" || status === "trialing",
    metadataUserId: subscription.metadata?.userId?.trim() || null,
  };
}
