import Stripe from 'stripe';

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: '2026-02-25.clover',
});

export type StripePlan = 'pro' | 'premium';

/**
 * The Stripe price ID for a plan.
 *
 * Read at call time, not module load, and it throws rather than handing back
 * `undefined`: a checkout built on a missing price ID fails at Stripe with an
 * opaque error, and the same `!`-assertion pattern in the webhook used to
 * downgrade paying customers to `free`. See `@/lib/stripe-plans`.
 */
export function stripePriceId(plan: StripePlan): string {
  const envVar = plan === 'pro' ? 'STRIPE_PRICE_PRO' : 'STRIPE_PRICE_PREMIUM';
  const priceId = process.env[envVar];
  if (!priceId) {
    throw new Error(`${envVar} is not configured on this deployment.`);
  }
  return priceId;
}
