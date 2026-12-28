/**
 * Who is calling a paid route: a guest, a signed-in user, or "we could not tell".
 *
 * The third case is the point of this module. The summarize route used to wrap
 * the whole lookup in one `try { } catch { treat as guest }`, so when
 * `users.getProfile` threw for every signed-in user, every signed-in user was
 * served as a guest for months: no free quota, no usage counter, no admin
 * bypass, and nothing in the logs. A lookup that *throws* is now an error the
 * route must surface, never a downgrade.
 *
 * Guest is reserved for the two states that are genuinely anonymous:
 * - no token at all;
 * - a token Convex does not recognise (`getCurrentUser` returns null — an
 *   expired session, for instance).
 *
 * `getToken` itself throwing is an error too: at that point we do not know
 * whether a session cookie was present, and guessing "guest" is exactly the
 * failure this module exists to prevent.
 *
 * Pure apart from the injected lookups, so it is testable without Next.js or
 * Convex (`tests/unit/resolveCaller.test.ts`).
 */

export interface CurrentUser {
  userId: string;
  email?: string | null;
  emailVerified?: boolean | null;
}

export interface CallerProfile {
  tier?: string | null;
}

export interface ResolveCallerDeps {
  getToken: () => Promise<string | null | undefined>;
  fetchCurrentUser: (token: string) => Promise<CurrentUser | null>;
  fetchProfile: (userId: string, token: string) => Promise<CallerProfile | null>;
  /** Lower-cased admin emails — see `parseAdminEmails`. */
  adminEmails: readonly string[];
}

export type CallerResolution =
  | { kind: 'guest' }
  | {
      kind: 'user';
      userId: string;
      tier: string;
      /** False: no paid summary, see /api/summarize. */
      emailVerified: boolean;
      /** Listed in `ADMIN_EMAILS`: no summary limit of any kind. */
      isAdmin: boolean;
    }
  | { kind: 'error'; error: unknown };

/** `ADMIN_EMAILS` is a comma-separated list; matching is case-insensitive. */
export function parseAdminEmails(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function resolveCaller(deps: ResolveCallerDeps): Promise<CallerResolution> {
  try {
    const token = await deps.getToken();
    if (!token) return { kind: 'guest' };

    const currentUser = await deps.fetchCurrentUser(token);
    if (!currentUser) return { kind: 'guest' };

    const { userId } = currentUser;
    const profile = await deps.fetchProfile(userId, token);

    // Same rules as before the extraction: an admin is premium whatever the
    // profile says; a user without a profile row yet is free.
    // Only a checked address makes an admin: signing up with a password proves
    // nothing, so anyone could type the owner's email and take their rights.
    const email = currentUser.email?.toLowerCase() ?? '';
    const emailVerified = currentUser.emailVerified === true;
    const isAdmin = emailVerified && email !== '' && deps.adminEmails.includes(email);

    return {
      kind: 'user',
      userId,
      tier: isAdmin ? 'premium' : (profile?.tier ?? 'free'),
      emailVerified,
      isAdmin,
    };
  } catch (error) {
    return { kind: 'error', error };
  }
}
