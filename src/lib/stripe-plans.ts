/**
 * Mapping between Stripe price IDs and the tier they grant.
 *
 * Pure and dependency-free so the decision can be tested without a Stripe
 * account, an HTTP request, or environment stubbing — the transport stays in
 * the route, the rule lives here.
 *
 * The rule this file exists to enforce: **an unknown price is never `free`.**
 * The previous mapping was built at module load with
 * `{ [process.env.STRIPE_PRICE_PRO!]: 'pro', ... }` and read with
 * `?? 'free'`, which meant a missing env var collapsed both keys onto the
 * string `"undefined"` and every real price resolved to `free` — so completing
 * a checkout silently downgraded the customer who had just paid. An
 * unrecognised price is a configuration failure, and it must say so.
 */

export type PaidTier = 'pro' | 'premium';

export interface StripePriceConfig {
  pro: string | undefined;
  premium: string | undefined;
}

/** Thrown when the deployment has no usable price configuration. */
export class StripePlanConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StripePlanConfigError';
  }
}

/**
 * Resolves a Stripe price ID to the tier it grants.
 *
 * @returns the tier, or `null` when the price is unrecognised — callers must
 *   treat `null` as "don't know", never as "free".
 * @throws {StripePlanConfigError} when the deployment is missing a price ID,
 *   so a misconfiguration fails loudly instead of downgrading paying users.
 */
export function resolveTier(
  priceId: string | null | undefined,
  config: StripePriceConfig
): PaidTier | null {
  const missing = (['pro', 'premium'] as const).filter((k) => !config[k]);
  if (missing.length > 0) {
    throw new StripePlanConfigError(
      `Stripe price IDs not configured: ${missing
        .map((k) => `STRIPE_PRICE_${k.toUpperCase()}`)
        .join(', ')}`
    );
  }

  if (!priceId) return null;
  if (priceId === config.pro) return 'pro';
  if (priceId === config.premium) return 'premium';
  return null;
}

/** The price configuration held by this deployment. */
export function stripePriceConfig(): StripePriceConfig {
  return {
    pro: process.env.STRIPE_PRICE_PRO,
    premium: process.env.STRIPE_PRICE_PREMIUM,
  };
}
