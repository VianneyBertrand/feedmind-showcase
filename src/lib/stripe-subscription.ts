import type Stripe from 'stripe';

/**
 * Statuses under which a subscription still exists for the customer, best
 * first. `canceled` and `incomplete_expired` are over; `incomplete` never
 * started (the first payment did not go through) and expires by itself.
 */
const LIVE_STATUSES: readonly Stripe.Subscription.Status[] = [
  'active',
  'trialing',
  'past_due',
  'unpaid',
  'paused',
];

/** The subscription a new plan must replace rather than sit next to. */
export function currentSubscription(
  subscriptions: readonly Stripe.Subscription[]
): Stripe.Subscription | null {
  for (const status of LIVE_STATUSES) {
    const found = subscriptions.find((s) => s.status === status);
    if (found) return found;
  }
  return null;
}

/**
 * Billing portal parameters for a customer who already has a subscription and
 * asks for `priceId`.
 *
 * Stripe Checkout can only create subscriptions. Sending a Pro customer there
 * for Premium left both running: billed twice, and cancelling the old one
 * put the account back to `free`. The portal's confirmation page changes the
 * existing subscription instead, after showing the customer what they will pay.
 *
 * Without a plan to change (same price) or with a payment to settle first
 * (`past_due`, `unpaid`, `paused`), it opens the portal's home page.
 */
export function planChangeSession(
  subscription: Stripe.Subscription,
  priceId: string,
  appUrl: string
): Stripe.BillingPortal.SessionCreateParams {
  const params: Stripe.BillingPortal.SessionCreateParams = {
    customer:
      typeof subscription.customer === 'string'
        ? subscription.customer
        : subscription.customer.id,
    return_url: `${appUrl}/`,
  };

  const item = subscription.items.data[0];
  const canChange = subscription.status === 'active' || subscription.status === 'trialing';
  if (!canChange || !item || item.price.id === priceId) return params;

  return {
    ...params,
    flow_data: {
      type: 'subscription_update_confirm',
      subscription_update_confirm: {
        subscription: subscription.id,
        items: [{ id: item.id, price: priceId, quantity: 1 }],
      },
      after_completion: {
        type: 'redirect',
        redirect: { return_url: `${appUrl}/?checkout=success` },
      },
    },
  };
}

/**
 * Written on every subscription cancelled because its account was deleted.
 * Stripe shows it in the Dashboard, and the webhook reads it to recognise the
 * `customer.subscription.deleted` that follows: by then the profile is gone,
 * which is expected and not worth a report.
 */
export const ACCOUNT_DELETED = 'FeedMind account deleted';

/**
 * Every subscription that could still charge the customer. Wider than
 * `currentSubscription`: `incomplete` is included, because a first payment
 * completed after the account is gone would start billing someone who left.
 */
export function subscriptionsToCancel(
  subscriptions: readonly Stripe.Subscription[]
): Stripe.Subscription[] {
  return subscriptions.filter(
    (s) => s.status !== 'canceled' && s.status !== 'incomplete_expired'
  );
}
