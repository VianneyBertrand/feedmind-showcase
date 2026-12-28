import { NextRequest, NextResponse } from 'next/server';
import { stripe } from '@/lib/stripe';
import { fetchQuery, fetchMutation } from 'convex/nextjs';
import { api } from '../../../../../convex/_generated/api';
import type Stripe from 'stripe';
import { resolveTier, stripePriceConfig } from '@/lib/stripe-plans';
import { reportError } from '@/lib/report-error';
import { ACCOUNT_DELETED } from '@/lib/stripe-subscription';

const ROUTE = 'stripe/webhook';

async function updateUserTier(
  customerId: string,
  tier: 'free' | 'pro' | 'premium',
  subscriptionId: string,
  status: string,
  { accountDeleted = false }: { accountDeleted?: boolean } = {}
) {
  // Find user by Stripe customer ID, then update tier via Convex
  const secret = process.env.INTERNAL_API_SECRET ?? '';
  const profile = await fetchQuery(api.users.getByStripeCustomerId, {
    stripeCustomerId: customerId,
    secret,
  });
  if (!profile) {
    // Cancelled by DELETE /api/account: the profile is meant to be gone.
    if (accountDeleted) return;
    const message = `No user found for Stripe customer ${customerId}`;
    console.warn(`[webhook] ${message}`);
    await reportError(new Error(message), {
      route: ROUTE,
      reason: 'unknown_customer',
      level: 'warning',
    });
    return;
  }
  // The end of a subscription only counts if it is the one the account runs
  // on: an older one closing must not take away the plan that replaced it.
  if (
    tier === 'free' &&
    profile.stripeSubscriptionId &&
    profile.stripeSubscriptionId !== subscriptionId
  ) {
    console.warn(
      `[webhook] ${status} on ${subscriptionId}, but customer ${customerId} is on ${profile.stripeSubscriptionId}: tier left unchanged`
    );
    return;
  }
  await fetchMutation(api.users.updateTier, {
    userId: profile.userId,
    tier,
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscriptionId,
    stripeSubscriptionStatus: status,
    secret,
  });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const body = await request.text();
  const sig = request.headers.get('stripe-signature');

  if (!sig) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch (err) {
    console.error('[webhook] signature verification failed', err);
    await reportError(err, { route: ROUTE, reason: 'signature_verification_failed' });
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode !== 'subscription') break;

        const subscription = await stripe.subscriptions.retrieve(session.subscription as string);
        const priceId = subscription.items.data[0]?.price.id;
        const tier = resolveTier(priceId, stripePriceConfig());

        // An unrecognised price means we cannot know what was bought. Leaving
        // the tier untouched and failing the delivery (Stripe retries) is the
        // only safe answer — writing `free` here would downgrade the customer
        // at the exact moment they paid.
        if (!tier) {
          const message = `Unknown price ${priceId} on checkout for customer ${session.customer}: tier left unchanged`;
          console.error(`[webhook] ${message}`);
          await reportError(new Error(message), { route: ROUTE, reason: 'unknown_price' });
          return NextResponse.json({ error: 'Unknown price' }, { status: 500 });
        }

        await updateUserTier(
          session.customer as string,
          tier,
          subscription.id,
          subscription.status
        );
        break;
      }

      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription;
        const priceId = subscription.items.data[0]?.price.id;

        if (subscription.status === 'active' || subscription.status === 'trialing') {
          const tier = resolveTier(priceId, stripePriceConfig());

          if (!tier) {
            const message = `Unknown price ${priceId} on an active subscription for customer ${subscription.customer}: tier left unchanged`;
            console.error(`[webhook] ${message}`);
            await reportError(new Error(message), { route: ROUTE, reason: 'unknown_price' });
            return NextResponse.json({ error: 'Unknown price' }, { status: 500 });
          }

          await updateUserTier(
            subscription.customer as string,
            tier,
            subscription.id,
            subscription.status
          );
        } else {
          // paused, past_due, etc. → downgrade to free
          await updateUserTier(
            subscription.customer as string,
            'free',
            subscription.id,
            subscription.status
          );
        }
        break;
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription;
        await updateUserTier(
          subscription.customer as string,
          'free',
          subscription.id,
          'cancelled',
          { accountDeleted: subscription.cancellation_details?.comment === ACCOUNT_DELETED }
        );
        break;
      }
    }

    return NextResponse.json({ received: true });
  } catch (err) {
    console.error('[webhook] processing error', err);
    await reportError(err, { route: ROUTE, reason: 'processing_error' });
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
