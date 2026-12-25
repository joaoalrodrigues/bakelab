import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  extractSubscriptionSyncFields,
  getStripeWebhookSecret,
  retrieveStripeSubscription,
  verifyStripeWebhookSignature,
  type StripeCheckoutSession,
  type StripeInvoice,
  type StripeSubscription,
  type StripeWebhookEvent,
} from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function persistSubscription(subscription: StripeSubscription) {
  const fields = extractSubscriptionSyncFields(subscription);

  const updateData = {
    plan: fields.plan,
    stripeCustomerId: fields.stripeCustomerId,
    stripeSubscriptionId: fields.stripeSubscriptionId,
    stripePriceId: fields.stripePriceId,
    subscriptionStatus: fields.subscriptionStatus,
    currentPeriodEnd: fields.currentPeriodEnd,
    cancelAtPeriodEnd: fields.cancelAtPeriodEnd,
    trialEndsAt: fields.trialEndsAt,
  };

  const byCustomer = await prisma.user.updateMany({
    where: { stripeCustomerId: fields.stripeCustomerId },
    data: updateData,
  });

  if (byCustomer.count === 0 && fields.metadataUserId) {
    await prisma.user.updateMany({
      where: { id: fields.metadataUserId },
      data: updateData,
    });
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

  if (!verifyStripeWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid Stripe signature." },
      { status: 400 }
    );
  }

  let event: StripeWebhookEvent;
  try {
    event = JSON.parse(rawBody) as StripeWebhookEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as unknown as StripeCheckoutSession;
        if (session.subscription && typeof session.subscription === "string") {
          const subscription = await retrieveStripeSubscription(
            session.subscription
          );
          await persistSubscription(subscription);
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as unknown as StripeSubscription;
        await persistSubscription(subscription);
        break;
      }

      case "invoice.payment_failed": {
        const invoice = event.data.object as unknown as StripeInvoice;
        if (invoice.subscription && typeof invoice.subscription === "string") {
          await prisma.user.updateMany({
            where: { stripeSubscriptionId: invoice.subscription },
            data: { subscriptionStatus: "past_due" },
          });
        }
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
