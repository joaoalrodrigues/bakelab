import { NextResponse, type NextRequest } from "next/server";
import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import {
  extractSubscriptionSyncFields,
  getStripeWebhookSecret,
  requireStripe,
} from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function syncActiveOrUpdatedSubscription(
  subscription: Stripe.Subscription,
  fallbackUserId?: string | null
) {
  const fields = extractSubscriptionSyncFields(subscription);
  const targetUserId = fields.metadataUserId ?? fallbackUserId ?? null;

  const isActiveOrTrialing =
    fields.subscriptionStatus === "active" ||
    fields.subscriptionStatus === "trialing";

  const updateData = isActiveOrTrialing
    ? {
        plan: "PRO",
        hasUsedTrial: true,
        stripeCustomerId: fields.stripeCustomerId,
        stripeSubscriptionId: fields.stripeSubscriptionId,
        stripePriceId: fields.stripePriceId,
        stripeCurrentPeriodEnd: fields.stripeCurrentPeriodEnd,
        subscriptionStatus: fields.subscriptionStatus,
        cancelAtPeriodEnd: fields.cancelAtPeriodEnd,
        trialEndsAt: fields.trialEndsAt,
      }
    : {
        plan: fields.plan,
        stripeCustomerId: fields.stripeCustomerId,
        stripeSubscriptionId: fields.stripeSubscriptionId,
        stripePriceId: fields.stripePriceId,
        stripeCurrentPeriodEnd: fields.stripeCurrentPeriodEnd,
        subscriptionStatus: fields.subscriptionStatus,
        cancelAtPeriodEnd: fields.cancelAtPeriodEnd,
        trialEndsAt: fields.trialEndsAt,
      };

  const byCustomer = await prisma.user.updateMany({
    where: { stripeCustomerId: fields.stripeCustomerId },
    data: updateData,
  });

  if (byCustomer.count === 0 && targetUserId) {
    await prisma.user.updateMany({
      where: { id: targetUserId },
      data: updateData,
    });
  }
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : subscription.customer.id;
  const metadataUserId = subscription.metadata?.userId?.trim() || null;

  const revertData = {
    plan: "FREE",
    stripeSubscriptionId: null,
    stripePriceId: null,
    stripeCurrentPeriodEnd: null,
    subscriptionStatus: "canceled",
    cancelAtPeriodEnd: false,
    trialEndsAt: null,
  };

  const bySub = await prisma.user.updateMany({
    where: { stripeSubscriptionId: subscription.id },
    data: revertData,
  });

  if (bySub.count === 0) {
    const byCustomer = await prisma.user.updateMany({
      where: { stripeCustomerId: customerId },
      data: revertData,
    });

    if (byCustomer.count === 0 && metadataUserId) {
      await prisma.user.updateMany({
        where: { id: metadataUserId },
        data: revertData,
      });
    }
  }
}

export async function POST(request: NextRequest) {
  const webhookSecret = getStripeWebhookSecret();
  if (!webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook secret is not configured." },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  let stripeClient: Stripe;
  try {
    stripeClient = requireStripe();
  } catch {
    return NextResponse.json(
      { error: "Stripe secret key is not configured." },
      { status: 503 }
    );
  }

  let event: Stripe.Event;
  try {
    event = stripeClient.webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret
    );
  } catch (err) {
    console.warn("[stripe/webhook] invalid signature:", err);
    return NextResponse.json(
      { error: "Invalid Stripe signature." },
      { status: 400 }
    );
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const subscriptionId =
          typeof session.subscription === "string"
            ? session.subscription
            : session.subscription?.id ?? null;

        if (subscriptionId) {
          const subscription =
            await stripeClient.subscriptions.retrieve(subscriptionId);
          await syncActiveOrUpdatedSubscription(
            subscription,
            session.metadata?.userId ?? session.client_reference_id
          );
        }
        break;
      }

      case "customer.subscription.updated": {
        const subscription = event.data.object as Stripe.Subscription;
        await syncActiveOrUpdatedSubscription(subscription);
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        await handleSubscriptionDeleted(subscription);
        break;
      }

      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error(`[stripe/webhook] error handling ${event.type}:`, err);
    return NextResponse.json(
      { error: "Webhook handler failed." },
      { status: 500 }
    );
  }
}
