import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  computeYearlySavingsPct,
  formatPlanPrice,
  getDefaultBillingCurrency,
  getFallbackProPricing,
  getStripePriceId,
  resolvePlanFromSubscriptionStatus,
} from "../pricing-plans";
import {
  extractSubscriptionSyncFields,
  resolveProPricingFromStripe,
  verifyStripeWebhookSignature,
} from "../stripe";

function signStripePayload(
  rawBody: string,
  secret: string,
  timestamp: number
): string {
  const sig = createHmac("sha256", secret)
    .update(`${timestamp}.${rawBody}`, "utf8")
    .digest("hex");
  return `t=${timestamp},v1=${sig}`;
}

// 1. Default billing currency by locale
assert.equal(getDefaultBillingCurrency("pt"), "BRL");
assert.equal(getDefaultBillingCurrency("en"), "EUR");

// 2. Price formatting
assert.match(formatPlanPrice(29, "BRL"), /29/);
assert.match(formatPlanPrice(9, "EUR"), /9/);

// 3. Stripe price lookup from env
assert.equal(
  getStripePriceId("BRL", "monthly", {
    STRIPE_PRICE_BRL_MONTHLY: "price_brl_m",
  }),
  "price_brl_m"
);
assert.equal(getStripePriceId("EUR", "yearly", {}), null);

// 4. Plan status mapping
assert.equal(resolvePlanFromSubscriptionStatus("trialing"), "PRO");
assert.equal(resolvePlanFromSubscriptionStatus("active"), "PRO");
assert.equal(resolvePlanFromSubscriptionStatus("past_due"), "PRO");
assert.equal(resolvePlanFromSubscriptionStatus("canceled"), "FREE");
assert.equal(resolvePlanFromSubscriptionStatus("unpaid"), "FREE");
assert.equal(resolvePlanFromSubscriptionStatus(null), "FREE");

// 5. Webhook HMAC verification
const secret = "whsec_test_secret_123";
const body = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
const now = 1_766_000_000;
const validHeader = signStripePayload(body, secret, now);

assert.equal(
  verifyStripeWebhookSignature(body, validHeader, secret, {
    nowUnixSeconds: now + 30,
  }),
  true
);
assert.equal(
  verifyStripeWebhookSignature(body, validHeader, "whsec_wrong", {
    nowUnixSeconds: now + 30,
  }),
  false
);
assert.equal(
  verifyStripeWebhookSignature(body + " ", validHeader, secret, {
    nowUnixSeconds: now + 30,
  }),
  false
);
assert.equal(
  verifyStripeWebhookSignature(body, validHeader, secret, {
    nowUnixSeconds: now + 600,
  }),
  false
);
assert.equal(
  verifyStripeWebhookSignature(body, null, secret, { nowUnixSeconds: now }),
  false
);

// 6. Subscription field extraction
const extracted = extractSubscriptionSyncFields({
  id: "sub_123",
  customer: "cus_456",
  status: "trialing",
  cancel_at_period_end: false,
  current_period_end: 1_767_000_000,
  trial_end: 1_766_500_000,
  metadata: { userId: "user_789" },
  items: { data: [{ price: { id: "price_eur_m" } }] },
});

assert.equal(extracted.plan, "PRO");
assert.equal(extracted.stripeCustomerId, "cus_456");
assert.equal(extracted.stripeSubscriptionId, "sub_123");
assert.equal(extracted.stripePriceId, "price_eur_m");
assert.equal(extracted.metadataUserId, "user_789");
assert.equal(extracted.currentPeriodEnd?.getTime(), 1_767_000_000 * 1000);
assert.equal(extracted.trialEndsAt?.getTime(), 1_766_500_000 * 1000);

// 7. Dynamic savings calculation & fallback pricing
assert.equal(computeYearlySavingsPct(29, 290), 17);
assert.equal(computeYearlySavingsPct(9, 90), 17);
assert.equal(computeYearlySavingsPct(10, 120), 0);
assert.equal(computeYearlySavingsPct(10, 150), 0);
assert.equal(getFallbackProPricing("BRL").source, "fallback");
assert.equal(getFallbackProPricing("EUR").yearlySavingsPct, 17);

async function runAsyncChecks() {
  const unconfigured = await resolveProPricingFromStripe("BRL", {});
  assert.equal(unconfigured.source, "fallback");
  assert.equal(unconfigured.monthlyAmount, 29);
  assert.equal(unconfigured.yearlyAmount, 290);
  console.log("stripe.test.ts: ALL PASSED");
}

void runAsyncChecks();
