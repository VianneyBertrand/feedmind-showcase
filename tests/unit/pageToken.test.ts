import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  getToken: vi.fn(),
  reportError: vi.fn(async () => {}),
  headers: new Headers(),
}));
vi.mock('next/server', () => ({ after: (fn: () => unknown) => fn() }));
vi.mock('next/headers', () => ({ headers: async () => h.headers }));
vi.mock('@/lib/report-error', () => ({ reportError: h.reportError }));
vi.mock('@convex-dev/better-auth/nextjs', () => ({
  convexBetterAuthNextJs: () => ({ getToken: h.getToken }),
}));

import { getPageToken, redirectSignedIn } from '@/lib/auth-server';

describe('getPageToken', () => {
  afterEach(() => vi.restoreAllMocks());

  it('gives the token of a live session', async () => {
    h.getToken.mockResolvedValue('tok');
    expect(await getPageToken()).toBe('tok');
  });

  it('an unreachable database is no token, and is reported', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.getToken.mockRejectedValue(new TypeError('fetch failed'));
    expect(await getPageToken()).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
    expect(h.reportError).toHaveBeenCalledOnce();
  });

  it("lets Next's own control flow through", async () => {
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/;307;' });
    h.getToken.mockRejectedValue(redirect);
    await expect(getPageToken()).rejects.toBe(redirect);
  });
});

describe('redirectSignedIn', () => {
  beforeEach(() => {
    h.headers = new Headers();
  });

  const goesHome = { digest: expect.stringContaining('NEXT_REDIRECT') };

  it('sends a live session home', async () => {
    h.getToken.mockResolvedValue('tok');
    await expect(redirectSignedIn()).rejects.toMatchObject(goesHome);
  });

  it('leaves the form open without a session, even with a dead cookie', async () => {
    h.getToken.mockResolvedValue(undefined);
    h.headers = new Headers({ cookie: 'better-auth.session_token=x' });
    await expect(redirectSignedIn()).resolves.toBeUndefined();
  });

  it('when the check fails, the cookie decides', async () => {
    h.getToken.mockRejectedValue(new TypeError('fetch failed'));
    await expect(redirectSignedIn()).resolves.toBeUndefined();
    h.headers = new Headers({ cookie: 'better-auth.session_token=x' });
    await expect(redirectSignedIn()).rejects.toMatchObject(goesHome);
  });
});
