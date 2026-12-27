import { createHmac, timingSafeEqual } from "node:crypto";
import {
  computeYearlySavingsPct,
  getFallbackProPricing,
  getStripePriceId,
  resolvePlanFromSubscriptionStatus,
  type BillingCurrency,
  type ResolvedProPricing,
} from "@/lib/pricing-plans";

const STRIPE_API_BASE = "https://api.stripe.com/v1";

export interface StripeCustomer {
  id: string;
  email?: string | null;
}

export interface StripeCheckoutSession {
  id: string;
  url: string | null;
  customer: string | null;
  subscription: string | null;
  metadata?: Record<string, string> | null;
}

export interface StripeBillingPortalSession {
  id: string;
  url: string;
}

export interface StripeSubscriptionItem {
  price?: {
    id?: string;
  };
  current_period_end?: number;
}

export interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number | null;
  trial_end?: number | null;
  metadata?: Record<string, string> | null;
  items?: {
    data?: StripeSubscriptionItem[];
  };
}

export interface StripePrice {
  id: string;
  currency: string;
  unit_amount: number | null;
  active?: boolean;
  recurring?: {
    interval?: string;
    interval_count?: number;
  } | null;
}

export interface StripeInvoice {
  id: string;
  customer?: string | null;
  subscription?: string | null;
}

export interface StripeWebhookEvent<T = Record<string, unknown>> {
  id: string;
  type: string;
  data: {
    object: T;
  };
}

export interface SubscriptionSyncFields {
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  stripePriceId: string | null;
  subscriptionStatus: string;
  plan: "FREE" | "PRO";
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  trialEndsAt: Date | null;
  metadataUserId: string | null;
}

export function isStripeConfigured(
  env: Record<string, string | undefined> = process.env
): boolean {
  return Boolean(env.STRIPE_SECRET_KEY?.trim());
}

export function getStripeWebhookSecret(
  env: Record<string, string | undefined> = process.env
): string | null {
  const raw = env.STRIPE_WEBHOOK_SECRET?.trim();
  return raw && raw.length > 0 ? raw : null;
}

function getStripeSecretKey(
  env: Record<string, string | undefined> = process.env
): string {
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    throw new Error("STRIPE_NOT_CONFIGURED");
  }
  return key;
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

async function stripeRequest<T>(
  path: string,
  options: {
    method: "GET" | "POST";
    params?: URLSearchParams;
    revalidateSeconds?: number;
  }
): Promise<T> {
  const secretKey = getStripeSecretKey();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${secretKey}`,
  };

  let body: string | undefined;
  if (options.method === "POST" && options.params) {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    body = options.params.toString();
  }

  const fetchInit: RequestInit & { next?: { revalidate: number } } = {
    method: options.method,
    headers,
    body,
  };

  if (options.method === "GET" && options.revalidateSeconds) {
    fetchInit.next = { revalidate: options.revalidateSeconds };
  } else {
    fetchInit.cache = "no-store";
  }

  const response = await fetch(`${STRIPE_API_BASE}${path}`, fetchInit);

  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: { message?: string } })
    | null;

  if (!response.ok || !payload) {
    const message =
      payload?.error?.message ??
      `Stripe API request failed with status ${response.status}`;
    throw new Error(message);
  }

  return payload;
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

  const params = new URLSearchParams();
  params.set("email", input.email);
  params.set("name", input.name);
  params.set("metadata[userId]", input.userId);

  const customer = await stripeRequest<StripeCustomer>("/customers", {
    method: "POST",
    params,
  });
  return customer.id;
}

export async function createStripeCheckoutSession(input: {
  customerId: string;
  priceId: string;
  userId: string;
  locale: "pt" | "en";
  successUrl: string;
  cancelUrl: string;
  trialDays: number;
}): Promise<StripeCheckoutSession> {
  const params = new URLSearchParams();
  params.set("mode", "subscription");
  params.set("customer", input.customerId);
  params.set("line_items[0][price]", input.priceId);
  params.set("line_items[0][quantity]", "1");
  params.set("success_url", input.successUrl);
  params.set("cancel_url", input.cancelUrl);
  params.set("allow_promotion_codes", "true");
  params.set("locale", input.locale === "pt" ? "pt-BR" : "en");
  params.set("client_reference_id", input.userId);
  params.set("metadata[userId]", input.userId);
  params.set("subscription_data[metadata][userId]", input.userId);

  if (input.trialDays > 0) {
    params.set(
      "subscription_data[trial_period_days]",
      String(input.trialDays)
    );
  }

  return stripeRequest<StripeCheckoutSession>("/checkout/sessions", {
    method: "POST",
    params,
  });
}

export async function createStripeBillingPortalSession(input: {
  customerId: string;
  returnUrl: string;
  locale: "pt" | "en";
}): Promise<StripeBillingPortalSession> {
  const params = new URLSearchParams();
  params.set("customer", input.customerId);
  params.set("return_url", input.returnUrl);
  params.set("locale", input.locale === "pt" ? "pt-BR" : "en");

  return stripeRequest<StripeBillingPortalSession>(
    "/billing_portal/sessions",
    {
      method: "POST",
      params,
    }
  );
}

export async function retrieveStripeSubscription(
  subscriptionId: string
): Promise<StripeSubscription> {
  return stripeRequest<StripeSubscription>(
    `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    { method: "GET" }
  );
}

export async function retrieveStripePrice(
  priceId: string,
  options?: { revalidateSeconds?: number }
): Promise<StripePrice> {
  return stripeRequest<StripePrice>(
    `/prices/${encodeURIComponent(priceId)}`,
    {
      method: "GET",
      revalidateSeconds: options?.revalidateSeconds ?? 3600,
    }
  );
}

/**
 * Fetches live recurring prices from Stripe (cached for 1 hour) and falls back
 * cleanly to `pricing-plans.ts` defaults if Stripe is unconfigured or unavailable.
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

  try {
    const [monthly, yearly] = await Promise.all([
      retrieveStripePrice(monthlyPriceId, { revalidateSeconds: 3600 }),
      retrieveStripePrice(yearlyPriceId, { revalidateSeconds: 3600 }),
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

    return {
      currency,
      monthlyAmount,
      yearlyAmount,
      yearlyMonthlyEquivalent: Number((yearlyAmount / 12).toFixed(2)),
      yearlySavingsPct: computeYearlySavingsPct(monthlyAmount, yearlyAmount),
      source: "stripe",
    };
  } catch (err) {
    console.warn(`[stripe] failed to fetch ${currency} prices:`, err);
    return getFallbackProPricing(currency);
  }
}

/**
 * Verifies the `Stripe-Signature` header using HMAC-SHA256 and constant-time comparison.
 */
export function verifyStripeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
  options?: { toleranceSeconds?: number; nowUnixSeconds?: number }
): boolean {
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(",").map((part) => part.trim());
  let timestamp: string | null = null;
  const v1Signatures: string[] = [];

  for (const part of parts) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex);
    const value = part.slice(eqIndex + 1);
    if (key === "t" && /^\d+$/.test(value)) {
      timestamp = value;
    } else if (key === "v1" && /^[0-9a-f]+$/i.test(value)) {
      v1Signatures.push(value.toLowerCase());
    }
  }

  if (!timestamp || v1Signatures.length === 0) return false;

  const tolerance = options?.toleranceSeconds ?? 300;
  const nowSec = options?.nowUnixSeconds ?? Math.floor(Date.now() / 1000);
  const tsNum = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > tolerance) {
    return false;
  }

  const expectedHex = createHmac("sha256", webhookSecret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  return v1Signatures.some((sigHex) => {
    try {
      const candidateBuf = Buffer.from(sigHex, "hex");
      if (candidateBuf.length !== expectedBuf.length) return false;
      return timingSafeEqual(candidateBuf, expectedBuf);
    } catch {
      return false;
    }
  });
}

export function extractSubscriptionSyncFields(
  subscription: StripeSubscription
): SubscriptionSyncFields {
  const firstItem = subscription.items?.data?.[0];
  const periodEndSec =
    subscription.current_period_end ?? firstItem?.current_period_end ?? null;
  const trialEndSec = subscription.trial_end ?? null;

  return {
    stripeCustomerId: String(subscription.customer),
    stripeSubscriptionId: subscription.id,
    stripePriceId: firstItem?.price?.id ?? null,
    subscriptionStatus: subscription.status,
    plan: resolvePlanFromSubscriptionStatus(subscription.status),
    currentPeriodEnd:
      typeof periodEndSec === "number" && Number.isFinite(periodEndSec)
        ? new Date(periodEndSec * 1000)
        : null,
    cancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
    trialEndsAt:
      typeof trialEndSec === "number" && Number.isFinite(trialEndSec)
        ? new Date(trialEndSec * 1000)
        : null,
    metadataUserId: subscription.metadata?.userId?.trim() || null,
  };
}
