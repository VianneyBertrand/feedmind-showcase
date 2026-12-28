import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/digest/unsubscribe/route';

const fetchMutation = vi.hoisted(() => vi.fn());
vi.mock('convex/nextjs', () => ({ fetchMutation }));
vi.mock('../../convex/lib/signedToken', () => ({ verifyUnsubscribeToken: (t: string) => (t === 'good' ? 'u1' : null) }));
vi.mock('@/lib/report-error', () => ({ reportError: vi.fn() }));

const at = (method: string) =>
  new NextRequest('https://feedmind.test/api/digest/unsubscribe?token=good', { method });

beforeEach(() => {
  fetchMutation.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('/api/digest/unsubscribe', () => {
  it.each([
    ['GET', GET],
    ['POST', POST],
  ])('turns the daily email off on %s', async (method, handler) => {
    expect((await handler(at(method))).status).toBe(200);
    expect(fetchMutation.mock.calls[0][1]).toMatchObject({ userId: 'u1' });
  });

  it('does not say it worked when it did not', async () => {
    fetchMutation.mockRejectedValue(new Error('down'));
    const res = await GET(at('GET'));
    expect(res.status).toBe(500);
    expect(await res.text()).toContain('Not unsubscribed yet');
  });
});
