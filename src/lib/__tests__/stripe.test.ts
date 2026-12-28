import assert from "node:assert/strict";
import Stripe from "stripe";
import {
  computeYearlySavingsPct,
  formatPlanPrice,
  getAllowedStripePriceIds,
  getDefaultBillingCurrency,
  getFallbackProPricing,
  getStripePriceId,
  resolvePlanFromSubscriptionStatus,
} from "../pricing-plans";
import {
  extractSubscriptionSyncFields,
  resolveProPricingFromStripe,
} from "../stripe";

// 1. Default billing currency by locale
assert.equal(getDefaultBillingCurrency("pt"), "BRL");
assert.equal(getDefaultBillingCurrency("en"), "EUR");

// 2. Price formatting
assert.match(formatPlanPrice(29, "BRL"), /29/);
assert.match(formatPlanPrice(9, "EUR"), /9/);

// 3. Stripe price lookup & allowlist from env
const sampleEnv = {
  STRIPE_PRICE_BRL_MONTHLY: "price_brl_m",
  STRIPE_PRICE_EUR_YEARLY: "price_eur_y",
};
assert.equal(getStripePriceId("BRL", "monthly", sampleEnv), "price_brl_m");
assert.equal(getStripePriceId("EUR", "monthly", sampleEnv), null);
assert.deepEqual(getAllowedStripePriceIds(sampleEnv), [
  "price_brl_m",
  "price_eur_y",
]);

// 4. Plan status mapping
assert.equal(resolvePlanFromSubscriptionStatus("trialing"), "PRO");
assert.equal(resolvePlanFromSubscriptionStatus("active"), "PRO");
assert.equal(resolvePlanFromSubscriptionStatus("past_due"), "PRO");
assert.equal(resolvePlanFromSubscriptionStatus("canceled"), "FREE");
assert.equal(resolvePlanFromSubscriptionStatus("unpaid"), "FREE");
assert.equal(resolvePlanFromSubscriptionStatus(null), "FREE");

// 5. Webhook constructEvent signature check via official Stripe SDK
const sdk = new Stripe("sk_test_dummy_123");
const secret = "whsec_test_secret_123";
const payload = JSON.stringify({
  id: "evt_1",
  object: "event",
  type: "customer.subscription.updated",
});
const validHeader = sdk.webhooks.generateTestHeaderString({
  payload,
  secret,
});
const parsedEvent = sdk.webhooks.constructEvent(payload, validHeader, secret);
assert.equal(parsedEvent.type, "customer.subscription.updated");
assert.throws(() =>
  sdk.webhooks.constructEvent(payload, validHeader, "whsec_wrong")
);

// 6. Subscription field extraction (Stripe v18+ item.current_period_end)
const extracted = extractSubscriptionSyncFields({
  id: "sub_123",
  customer: "cus_456",
  status: "trialing",
  cancel_at_period_end: false,
  trial_end: 1_766_500_000,
  metadata: { userId: "user_789" },
  items: {
    data: [{ price: { id: "price_eur_m" }, current_period_end: 1_767_000_000 }],
  },
} as unknown as Stripe.Subscription);

assert.equal(extracted.plan, "PRO");
assert.equal(extracted.markTrialUsed, true);
assert.equal(extracted.stripeCustomerId, "cus_456");
assert.equal(extracted.stripeSubscriptionId, "sub_123");
assert.equal(extracted.stripePriceId, "price_eur_m");
assert.equal(extracted.metadataUserId, "user_789");
assert.equal(
  extracted.stripeCurrentPeriodEnd?.getTime(),
  1_767_000_000 * 1000
);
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
