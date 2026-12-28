import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * DELETE /api/account: the subscription is cancelled before the account is
 * deleted, and nothing is deleted while it is still running.
 *
 * Deleting used to remove the data and leave the Stripe subscription alone,
 * so the card kept being charged for an account that no longer existed.
 *
 * Mocked at the route's boundaries: Stripe, Convex, the session and Sentry.
 */

const h = vi.hoisted(() => ({
  fetchQuery: vi.fn(),
  fetchMutation: vi.fn(),
  getToken: vi.fn(),
  listSubscriptions: vi.fn(),
  cancelSubscription: vi.fn(),
  captureException: vi.fn(),
  calls: [] as string[],
}));

vi.mock('convex/nextjs', () => ({ fetchQuery: h.fetchQuery, fetchMutation: h.fetchMutation }));
vi.mock('@/lib/auth-server', () => ({ getToken: h.getToken }));
vi.mock('@/lib/internal-secret', () => ({ internalSecret: () => 'test-secret' }));
vi.mock('@sentry/nextjs', () => ({
  captureException: h.captureException,
  flush: vi.fn(async () => true),
}));
vi.mock('@/lib/stripe', () => ({
  stripe: {
    subscriptions: { list: h.listSubscriptions, cancel: h.cancelSubscription },
  },
}));

const { DELETE } = await import('@/app/api/account/route');

function sub(id: string, status: string) {
  return { id, status, customer: 'cus_1' };
}

function signedIn(profile: Record<string, unknown> | null) {
  h.getToken.mockResolvedValue('token');
  h.fetchQuery
    .mockResolvedValueOnce({ userId: 'user-1', email: 'user@example.com' })
    .mockResolvedValueOnce(profile);
}

/** The request of a page that was showing that account. */
function pressedOn(accountId = 'user-1') {
  return new Request('https://feedmind.test/api/account', { method: 'DELETE', headers: { 'x-account-id': accountId } });
}

function reasons() {
  return h.captureException.mock.calls.map((c) => c[1]?.tags?.reason);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  h.calls.length = 0;
  h.listSubscriptions.mockResolvedValue({ data: [] });
  h.cancelSubscription.mockImplementation(async (id: string) => {
    h.calls.push(`cancel ${id}`);
    return { id, status: 'canceled' };
  });
  h.fetchMutation.mockImplementation(async () => {
    h.calls.push('delete');
  });
});

describe('DELETE /api/account', () => {
  it('refuses a signed-out caller and touches nothing', async () => {
    h.getToken.mockResolvedValue(undefined);

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(401);
    expect(h.listSubscriptions).not.toHaveBeenCalled();
    expect(h.fetchMutation).not.toHaveBeenCalled();
  });

  it('deletes nothing when the page showed another account than the one now signed in', async () => {
    signedIn({ tier: 'pro', stripeCustomerId: 'cus_1' });

    const res = await DELETE(pressedOn('user-2'));

    expect(res.status).toBe(409);
    expect(h.listSubscriptions).not.toHaveBeenCalled();
    expect(h.fetchMutation).not.toHaveBeenCalled();
  });

  it('deletes an account that never paid without calling Stripe', async () => {
    signedIn({ tier: 'free' });

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(200);
    expect(h.listSubscriptions).not.toHaveBeenCalled();
    expect(h.fetchMutation).toHaveBeenCalledWith(
      expect.anything(),
      { secret: 'test-secret' },
      { token: 'token' }
    );
  });

  it('cancels a running subscription, then deletes', async () => {
    signedIn({ tier: 'pro', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [sub('sub_live', 'active')] });

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(200);
    expect(h.listSubscriptions).toHaveBeenCalledWith(
      expect.objectContaining({ customer: 'cus_1' })
    );
    expect(h.cancelSubscription).toHaveBeenCalledWith('sub_live', {
      cancellation_details: { comment: 'FeedMind account deleted' },
    });
    expect(h.calls).toEqual(['cancel sub_live', 'delete']);
  });

  it('cancels every subscription that could still charge, and only those', async () => {
    signedIn({ tier: 'premium', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({
      data: [
        sub('sub_active', 'active'),
        sub('sub_past_due', 'past_due'),
        sub('sub_incomplete', 'incomplete'),
        sub('sub_canceled', 'canceled'),
        sub('sub_expired', 'incomplete_expired'),
      ],
    });

    await DELETE(pressedOn());

    expect(h.cancelSubscription.mock.calls.map((c) => c[0])).toEqual([
      'sub_active',
      'sub_past_due',
      'sub_incomplete',
    ]);
  });

  it('deletes a former customer whose subscriptions are all over', async () => {
    signedIn({ tier: 'free', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [sub('sub_old', 'canceled')] });

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(200);
    expect(h.cancelSubscription).not.toHaveBeenCalled();
    expect(h.calls).toEqual(['delete']);
  });

  it('deletes nothing when Stripe cannot cancel, and reports it', async () => {
    signedIn({ tier: 'pro', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [sub('sub_live', 'active')] });
    h.cancelSubscription.mockRejectedValue(new Error('Stripe is down'));

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(502);
    expect(h.fetchMutation).not.toHaveBeenCalled();
    expect(reasons()).toEqual(['subscription_cancel_failed']);
  });

  it('deletes nothing when the subscriptions cannot be listed', async () => {
    signedIn({ tier: 'pro', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockRejectedValue(new Error('Stripe is down'));

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(502);
    expect(h.fetchMutation).not.toHaveBeenCalled();
  });

  it('reports a deletion that fails after the cancellation', async () => {
    signedIn({ tier: 'pro', stripeCustomerId: 'cus_1' });
    h.listSubscriptions.mockResolvedValue({ data: [sub('sub_live', 'active')] });
    h.fetchMutation.mockRejectedValue(new Error('Convex is down'));

    const res = await DELETE(pressedOn());

    expect(res.status).toBe(500);
    expect(h.cancelSubscription).toHaveBeenCalledTimes(1);
    expect(reasons()).toEqual(['deletion_failed']);
  });
});
