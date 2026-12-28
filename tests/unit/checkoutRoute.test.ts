import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

/**
 * Who /api/checkout may sell a new subscription to: only someone who has none.
 * A Pro customer sent to Checkout for Premium ended up paying for both.
 *
 * Mocked at the route's boundaries: Stripe, Convex, the session and Sentry.
 */

const h = vi.hoisted(() => ({
  fetchQuery: vi.fn(),
  fetchMutation: vi.fn(),
  getToken: vi.fn(),
  listSubscriptions: vi.fn(),
  createCustomer: vi.fn(),
  createCheckout: vi.fn(),
  createPortal: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock('convex/nextjs', () => ({ fetchQuery: h.fetchQuery, fetchMutation: h.fetchMutation }));
vi.mock('@/lib/auth-server', () => ({ getToken: h.getToken }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => () => false }));
vi.mock('@sentry/nextjs', () => ({
  captureException: h.captureException,
  flush: vi.fn(async () => true),
}));
vi.mock('@/lib/stripe', () => ({
  stripePriceId: (plan: string) => `price_${plan}`,
  stripe: {
    subscriptions: { list: h.listSubscriptions },
    customers: { create: h.createCustomer },
    checkout: { sessions: { create: h.createCheckout } },
    billingPortal: { sessions: { create: h.createPortal } },
  },
}));

const { GET } = await import('@/app/api/checkout/route');

const APP = 'https://feedmind.test';
const CHECKOUT_URL = 'https://checkout.stripe.test/session';
const PORTAL_URL = 'https://billing.stripe.test/session';

function subscription(status: string, plan = 'pro') {
  return {
    id: `sub_${status}`,
    status,
    customer: 'cus_1',
    items: { data: [{ id: 'si_1', price: { id: `price_${plan}` } }] },
  };
}

function checkout(plan: string) {
  return GET(new NextRequest(`${APP}/api/checkout?plan=${plan}`));
}

function signedIn(profile: Record<string, unknown>) {
  h.getToken.mockResolvedValue('token');
  h.fetchQuery
    .mockResolvedValueOnce({ userId: 'user-1', email: 'user@example.com' })
    .mockResolvedValueOnce(profile);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  process.env.NEXT_PUBLIC_APP_URL = APP;
  h.listSubscriptions.mockResolvedValue({ data: [] });
  h.createCustomer.mockResolvedValue({ id: 'cus_new' });
  h.createCheckout.mockResolvedValue({ url: CHECKOUT_URL });
  h.createPortal.mockResolvedValue({ url: PORTAL_URL });
});

describe('/api/checkout without a subscription', () => {
  it('sends a first-time customer to Checkout', async () => {
    signedIn({ tier: 'free' });

    const res = await checkout('pro');

    expect(res.headers.get('location')).toBe(CHECKOUT_URL);
    expect(h.createCheckout.mock.calls[0][0]).toMatchObject({
      customer: 'cus_new',
      line_items: [{ price: 'price_pro', quantity: 1 }],
    });
  });

  it.each(['canceled', 'incomplete_expired', 'incomplete'])(
    'sells again after a subscription that is %s',
    async (status) => {
      signedIn({ tier: 'free', stripeCustomerId: 'cus_1' });
      h.listSubscriptions.mockResolvedValue({ data: [subscription(status)] });

      const res = await checkout('pro');

      expect(res.headers.get('location')).toBe(CHECKOUT_URL);
      expect(h.createCustomer).not.toHaveBeenCalled();
    }
  );
});

describe('/api/checkout with a subscription', () => {
  it.each([
    ['pro', 'premium'],
    ['premium', 'pro'],
  ])('changes the existing subscription from %s to %s', async (from, to) => {
    signedIn({ tier: from, stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [subscription('active', from)] });

    const res = await checkout(to);

    expect(h.createCheckout).not.toHaveBeenCalled();
    expect(res.headers.get('location')).toBe(PORTAL_URL);
    expect(h.createPortal.mock.calls[0][0]).toMatchObject({
      customer: 'cus_1',
      flow_data: {
        type: 'subscription_update_confirm',
        subscription_update_confirm: {
          subscription: 'sub_active',
          items: [{ id: 'si_1', price: `price_${to}`, quantity: 1 }],
        },
      },
    });
  });

  it('trusts Stripe, not a profile the webhook has not updated yet', async () => {
    signedIn({ tier: 'free', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [subscription('active')] });

    await checkout('premium');

    expect(h.createCheckout).not.toHaveBeenCalled();
  });

  it.each([
    ['already on that plan', subscription('active', 'premium')],
    ['with a payment to settle', subscription('past_due', 'pro')],
    ['with an unpaid subscription', subscription('unpaid', 'pro')],
  ])('opens the portal home for a customer %s', async (_, current) => {
    signedIn({ tier: 'free', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [current] });

    const res = await checkout('premium');

    expect(res.headers.get('location')).toBe(PORTAL_URL);
    expect(h.createPortal.mock.calls[0][0].flow_data).toBeUndefined();
    expect(h.createCheckout).not.toHaveBeenCalled();
  });

  it('never falls back to a second subscription when the portal fails', async () => {
    signedIn({ tier: 'pro', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [subscription('active')] });
    h.createPortal.mockRejectedValue(new Error('No portal configuration'));

    const res = await checkout('premium');

    expect(res.headers.get('location')).toBe('https://feedmind.test/pricing?checkout=failed');
    expect(h.createCheckout).not.toHaveBeenCalled();
    expect(h.captureException.mock.calls[0][1]).toMatchObject({ tags: { route: 'checkout' } });
  });
});
