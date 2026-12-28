import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * The webhook is the only writer of `tier`: a wrong answer here costs a
 * customer what they paid for. `stripePlans.test.ts` covers the price mapping,
 * this file covers what the route does with it, and that failures are reported.
 *
 * Mocked at the route's boundaries: Stripe, Convex and Sentry.
 */

const PRICE_PRO = 'price_pro_test';
const PRICE_PREMIUM = 'price_premium_test';

const constructEvent = vi.fn();
const subscriptionsRetrieve = vi.fn();

vi.mock('@/lib/stripe', () => ({
  stripe: {
    webhooks: { constructEvent: (...args: unknown[]) => constructEvent(...args) },
    subscriptions: { retrieve: (...args: unknown[]) => subscriptionsRetrieve(...args) },
  },
}));

const fetchQuery = vi.fn();
const fetchMutation = vi.fn();

vi.mock('convex/nextjs', () => ({
  fetchQuery: (...args: unknown[]) => fetchQuery(...args),
  fetchMutation: (...args: unknown[]) => fetchMutation(...args),
}));

const captureException = vi.fn();

vi.mock('@sentry/nextjs', () => ({
  captureException: (...args: unknown[]) => captureException(...args),
  flush: vi.fn(async () => true),
}));

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/stripe/webhook/route';

function webhookRequest(body: string, signature: string | null = 't=1,v1=sig'): NextRequest {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (signature !== null) headers.set('stripe-signature', signature);
  return new NextRequest('https://feedmind.app/api/stripe/webhook', {
    method: 'POST',
    body,
    headers,
  });
}

function checkoutCompleted() {
  return {
    id: 'evt_1',
    type: 'checkout.session.completed',
    data: {
      object: { mode: 'subscription', subscription: 'sub_123', customer: 'cus_123' },
    },
  };
}

function subscriptionWithPrice(priceId: string) {
  return {
    id: 'sub_123',
    status: 'active',
    customer: 'cus_123',
    items: { data: [{ price: { id: priceId } }] },
  };
}

/** The args of the single `users.updateTier` call, or undefined if none. */
function updateTierArgs(): Record<string, unknown> | undefined {
  const call = fetchMutation.mock.calls.find(
    (c) => (c[1] as Record<string, unknown> | undefined)?.tier !== undefined
  );
  return call?.[1] as Record<string, unknown> | undefined;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
  process.env.STRIPE_PRICE_PRO = PRICE_PRO;
  process.env.STRIPE_PRICE_PREMIUM = PRICE_PREMIUM;
  process.env.INTERNAL_API_SECRET = 'test-internal-secret';
  fetchQuery.mockResolvedValue({ userId: 'user-1' });
  fetchMutation.mockResolvedValue(undefined);
});

describe('POST /api/stripe/webhook — signature', () => {
  it('returns 400 and reports when the signature does not verify', async () => {
    constructEvent.mockImplementation(() => {
      throw new Error('No signatures found matching the expected signature');
    });

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(400);
    expect(fetchMutation).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0][1]).toMatchObject({
      tags: { route: 'stripe/webhook', reason: 'signature_verification_failed' },
    });
  });

  it('returns 400 without calling Stripe at all when the header is missing', async () => {
    const res = await POST(webhookRequest('{}', null));

    expect(res.status).toBe(400);
    expect(constructEvent).not.toHaveBeenCalled();
  });
});

describe('POST /api/stripe/webhook — checkout.session.completed', () => {
  it('grants the tier the price maps to', async () => {
    constructEvent.mockReturnValue(checkoutCompleted());
    subscriptionsRetrieve.mockResolvedValue(subscriptionWithPrice(PRICE_PREMIUM));

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(200);
    expect(updateTierArgs()).toMatchObject({
      userId: 'user-1',
      tier: 'premium',
      stripeCustomerId: 'cus_123',
      stripeSubscriptionId: 'sub_123',
      secret: 'test-internal-secret',
    });
    expect(captureException).not.toHaveBeenCalled();
  });

  it('grants pro for the pro price', async () => {
    constructEvent.mockReturnValue(checkoutCompleted());
    subscriptionsRetrieve.mockResolvedValue(subscriptionWithPrice(PRICE_PRO));

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(200);
    expect(updateTierArgs()).toMatchObject({ tier: 'pro' });
  });

  it('fails the delivery on an unknown price and leaves the tier untouched', async () => {
    // The regression this exists for: `?? 'free'` here turned a paid checkout
    // into a downgrade. A 500 makes Stripe retry, which is recoverable; a
    // wrong write is not.
    constructEvent.mockReturnValue(checkoutCompleted());
    subscriptionsRetrieve.mockResolvedValue(subscriptionWithPrice('price_something_else'));

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(500);
    expect(updateTierArgs()).toBeUndefined();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0][1]).toMatchObject({
      tags: { route: 'stripe/webhook', reason: 'unknown_price' },
    });
  });

  it('ignores a non-subscription checkout without writing anything', async () => {
    constructEvent.mockReturnValue({
      id: 'evt_2',
      type: 'checkout.session.completed',
      data: { object: { mode: 'payment', customer: 'cus_123' } },
    });

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(200);
    expect(subscriptionsRetrieve).not.toHaveBeenCalled();
    expect(fetchMutation).not.toHaveBeenCalled();
  });
});

describe('POST /api/stripe/webhook — subscription lifecycle', () => {
  it('downgrades to free when a subscription is deleted', async () => {
    constructEvent.mockReturnValue({
      id: 'evt_3',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_123', customer: 'cus_123', status: 'canceled' } },
    });

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(200);
    expect(updateTierArgs()).toMatchObject({ tier: 'free' });
  });

  it('downgrades to free when a subscription goes past_due', async () => {
    constructEvent.mockReturnValue({
      id: 'evt_4',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_123',
          customer: 'cus_123',
          status: 'past_due',
          items: { data: [{ price: { id: PRICE_PRO } }] },
        },
      },
    });

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(200);
    expect(updateTierArgs()).toMatchObject({ tier: 'free' });
  });

  it('fails the delivery on an unknown price for an ACTIVE subscription', async () => {
    constructEvent.mockReturnValue({
      id: 'evt_5',
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_123',
          customer: 'cus_123',
          status: 'active',
          items: { data: [{ price: { id: 'price_gone' } }] },
        },
      },
    });

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(500);
    expect(updateTierArgs()).toBeUndefined();
    expect(captureException.mock.calls[0][1]).toMatchObject({
      tags: { reason: 'unknown_price' },
    });
  });

  it('reports, and does not write, when the price env vars are unconfigured', async () => {
    // resolveTier throws rather than resolving everything to `free`. The route
    // must surface that as a 500, not as a silent mass downgrade.
    delete process.env.STRIPE_PRICE_PRO;
    delete process.env.STRIPE_PRICE_PREMIUM;
    constructEvent.mockReturnValue(checkoutCompleted());
    subscriptionsRetrieve.mockResolvedValue(subscriptionWithPrice(PRICE_PRO));

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(500);
    expect(updateTierArgs()).toBeUndefined();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0][1]).toMatchObject({
      tags: { reason: 'processing_error' },
    });
  });
});

describe('POST /api/stripe/webhook — an older subscription', () => {
  const onNewPlan = { userId: 'user-1', tier: 'premium', stripeSubscriptionId: 'sub_new' };

  it.each([
    ['deleted', 'canceled'],
    ['updated', 'past_due'],
  ])('does not take the current plan away when it is %s', async (event, status) => {
    fetchQuery.mockResolvedValue(onNewPlan);
    constructEvent.mockReturnValue({
      id: 'evt_6',
      type: `customer.subscription.${event}`,
      data: {
        object: {
          id: 'sub_old',
          customer: 'cus_123',
          status,
          items: { data: [{ price: { id: PRICE_PRO } }] },
        },
      },
    });

    const res = await POST(webhookRequest('{}'));

    expect(res.status).toBe(200);
    expect(updateTierArgs()).toBeUndefined();
  });

  it('still downgrades when the current one is deleted', async () => {
    fetchQuery.mockResolvedValue(onNewPlan);
    constructEvent.mockReturnValue({
      id: 'evt_7',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_new', customer: 'cus_123', status: 'canceled' } },
    });

    await POST(webhookRequest('{}'));

    expect(updateTierArgs()).toMatchObject({ tier: 'free' });
  });
});

describe('POST /api/stripe/webhook — unknown customer', () => {
  it('stays quiet when the subscription ended with its deleted account', async () => {
    fetchQuery.mockResolvedValue(null);
    constructEvent.mockReturnValue({
      id: 'evt_gone',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_123',
          customer: 'cus_123',
          status: 'canceled',
          cancellation_details: { comment: 'FeedMind account deleted' },
        },
      },
    });

    const res = await POST(webhookRequest('{}'));

    // DELETE /api/account removes the profile right after cancelling: an
    // unknown customer here is the expected outcome, not an anomaly.
    expect(res.status).toBe(200);
    expect(updateTierArgs()).toBeUndefined();
    expect(captureException).not.toHaveBeenCalled();
  });

  it('still reports an unknown customer on any other cancellation', async () => {
    fetchQuery.mockResolvedValue(null);
    constructEvent.mockReturnValue({
      id: 'evt_other',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_123', customer: 'cus_123', status: 'canceled' } },
    });

    await POST(webhookRequest('{}'));

    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it('reports when Stripe knows a customer this deployment does not', async () => {
    fetchQuery.mockResolvedValue(null);
    constructEvent.mockReturnValue(checkoutCompleted());
    subscriptionsRetrieve.mockResolvedValue(subscriptionWithPrice(PRICE_PRO));

    const res = await POST(webhookRequest('{}'));

    // Still 200: retrying will not conjure the profile. But it is reported.
    expect(res.status).toBe(200);
    expect(updateTierArgs()).toBeUndefined();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0][1]).toMatchObject({
      level: 'warning',
      tags: { reason: 'unknown_customer' },
    });
  });
});
