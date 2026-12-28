import { describe, it, expect, vi } from 'vitest';
import {
  resolveCaller,
  parseAdminEmails,
  type ResolveCallerDeps,
} from '../../src/lib/auth/resolve-caller';

/**
 * Caller resolution for /api/summarize.
 *
 * The load-bearing cases are the two "throws" ones: the route used to catch any
 * lookup failure and carry on as a guest, which is how every signed-in user
 * lost their quota, counter and admin bypass for months without a log line.
 */

function deps(overrides: Partial<ResolveCallerDeps> = {}): ResolveCallerDeps {
  return {
    getToken: async () => 'tok',
    fetchCurrentUser: async () => ({ userId: 'u1', email: 'someone@example.com', emailVerified: true }),
    fetchProfile: async () => ({ tier: 'pro' }),
    adminEmails: [],
    ...overrides,
  };
}

describe('resolveCaller', () => {
  it('no token → guest, without looking anything up', async () => {
    const fetchCurrentUser = vi.fn();
    const result = await resolveCaller(deps({ getToken: async () => null, fetchCurrentUser }));

    expect(result).toEqual({ kind: 'guest' });
    expect(fetchCurrentUser).not.toHaveBeenCalled();
  });

  it('empty-string token → guest', async () => {
    expect(await resolveCaller(deps({ getToken: async () => '' }))).toEqual({ kind: 'guest' });
  });

  it('token but no current user (expired session) → guest', async () => {
    const fetchProfile = vi.fn();
    const result = await resolveCaller(deps({ fetchCurrentUser: async () => null, fetchProfile }));

    expect(result).toEqual({ kind: 'guest' });
    expect(fetchProfile).not.toHaveBeenCalled();
  });

  it('user + profile → user with the profile tier', async () => {
    const fetchProfile = vi.fn(async () => ({ tier: 'pro' }));
    const result = await resolveCaller(deps({ fetchProfile }));

    expect(result).toEqual({ kind: 'user', userId: 'u1', tier: 'pro', emailVerified: true, isAdmin: false });
    expect(fetchProfile).toHaveBeenCalledWith('u1', 'tok');
  });

  it('user without a profile row yet → free', async () => {
    const result = await resolveCaller(deps({ fetchProfile: async () => null }));
    expect(result).toEqual({ kind: 'user', userId: 'u1', tier: 'free', emailVerified: true, isAdmin: false });
  });

  it('admin email → premium, whatever the profile says, case-insensitively', async () => {
    const result = await resolveCaller(
      deps({
        fetchCurrentUser: async () => ({ userId: 'admin', email: 'Boss@Example.com', emailVerified: true }),
        fetchProfile: async () => ({ tier: 'free' }),
        adminEmails: parseAdminEmails(' boss@example.com , other@example.com'),
      })
    );
    expect(result).toEqual({ kind: 'user', userId: 'admin', tier: 'premium', emailVerified: true, isAdmin: true });
  });

  // Signing up with a password proves nothing: anyone can type the owner's address.
  it.each([false, null, undefined])('an admin email with emailVerified %j is an ordinary account', async (emailVerified) => {
    const result = await resolveCaller(
      deps({
        fetchCurrentUser: async () => ({ userId: 'x', email: 'boss@example.com', emailVerified }),
        fetchProfile: async () => ({ tier: 'free' }),
        adminEmails: ['boss@example.com'],
      })
    );
    expect(result).toMatchObject({ kind: 'user', tier: 'free', emailVerified: false, isAdmin: false });
  });

  it('a user with no email is never matched as admin', async () => {
    const result = await resolveCaller(
      deps({
        fetchCurrentUser: async () => ({ userId: 'u1', email: null }),
        adminEmails: parseAdminEmails(''),
      })
    );
    expect(result).toMatchObject({ kind: 'user', tier: 'pro' });
  });

  it('getCurrentUser throws → error, NOT guest', async () => {
    const boom = new Error('Convex unreachable');
    const result = await resolveCaller(deps({ fetchCurrentUser: async () => { throw boom; } }));

    expect(result).toEqual({ kind: 'error', error: boom });
  });

  it('getProfile throws → error, NOT guest', async () => {
    const boom = new Error('ArgumentValidationError');
    const result = await resolveCaller(deps({ fetchProfile: async () => { throw boom; } }));

    expect(result).toEqual({ kind: 'error', error: boom });
  });

  it('getToken throws → error: we cannot tell whether a session was there', async () => {
    const boom = new Error('fetch failed');
    const result = await resolveCaller(deps({ getToken: async () => { throw boom; } }));

    expect(result).toEqual({ kind: 'error', error: boom });
  });
});

describe('parseAdminEmails', () => {
  it('splits, trims, lower-cases and drops empties', () => {
    expect(parseAdminEmails(' A@x.io,,b@Y.io , ')).toEqual(['a@x.io', 'b@y.io']);
  });

  it('unset → empty list', () => {
    expect(parseAdminEmails(undefined)).toEqual([]);
  });
});
