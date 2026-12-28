'use client';

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { authClient } from '@/lib/auth-client';
import { useQuery, useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { hasGuestData, getAllGuestData, clearAllGuestData } from '@/lib/guest/storage';
import { detectBrowserLanguage } from '@/lib/i18n/detect';

export type UserTier = 'free' | 'pro' | 'premium';
export type UiLocale = 'auto' | 'en' | 'fr';

interface AuthContextValue {
  user: { id: string; email: string; emailVerified: boolean; name?: string; image?: string } | null;
  tier: UserTier;
  summaryCount: number;
  uiLocale: UiLocale;
  loading: boolean;
  isGuest: boolean;
  /** Several checks of the session failed in a row: the user has to be told. */
  sessionUnreachable: boolean;
  refreshAuth: () => Promise<void>;
}

/** Wait before asking again who is signed in: 1 s, then twice as long each time, up to this. */
const MAX_RETRY_DELAY_MS = 30_000;
/** About 3 s: a hiccup stays unseen, an outage does not. */
const RETRIES_BEFORE_NOTICE = 2;

/**
 * Exporté pour un seul appelant : le plateau de tournage de la landing
 * (`src/components/landing/record/`), qui doit monter le vrai écran du fil avec
 * une session figée au lieu de la vraie. Le provider ci-dessous fait de l'auth
 * réelle et ne sait pas mentir — d'où l'accès direct au contexte.
 * Le code applicatif passe par `useAuth`, jamais par ceci.
 */
export const AuthContext = createContext<AuthContextValue | null>(null);
export type { AuthContextValue };

export function AuthProvider({
  children,
  maybeSignedIn,
}: {
  children: ReactNode;
  /**
   * Whether the request carried a session cookie, as read in the root layout.
   * Better Auth refetches the session on every mount, so `isPending` stays true
   * for a few hundred ms after a hard reload: without this hint every consumer
   * paints guest UI to signed-in users (and vice versa) before flipping.
   */
  maybeSignedIn?: boolean;
}) {
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const userId = session?.user?.id ?? null;

  // A check that failed is not an answer. Being signed out is one: the server
  // says it with an empty session, or a 401. Reading any failure as "signed
  // out" showed the landing page to signed-in users until they reloaded.
  const unanswered = !session?.user && error != null && error.status !== 401;
  // The last sure answer, which holds until the next one: first the server's
  // read of the cookie, then what each check says. The cookie's alone would
  // bring the app back after a sign-out, which does not reload the page.
  const [signedIn, setSignedIn] = useState(maybeSignedIn === true);
  const [retries, setRetries] = useState(0);
  if (!isPending && !unanswered) {
    if (signedIn !== Boolean(session?.user)) setSignedIn(Boolean(session?.user));
    if (retries !== 0) setRetries(0);
  }
  // A visitor does not wait for a failing check: nothing on screen needs it.
  const loading = isPending || (unanswered && signedIn);

  useEffect(() => {
    if (!unanswered) return;
    console.error('[auth] Session check failed, asking again:', error);
    const timer = setTimeout(() => {
      setRetries((n) => n + 1);
      void refetch();
    }, Math.min(1000 * 2 ** retries, MAX_RETRY_DELAY_MS));
    return () => clearTimeout(timer);
  }, [unanswered, error, retries, refetch]);

  // Convex reactive query for user profile — auto-updates when data changes
  const profile = useQuery(
    api.users.getProfile,
    userId ? { userId } : "skip"
  );

  // Migrate guest data on first sign-in
  const migrateGuestMutation = useMutation(api.migrateGuest.run);

  const migrateGuestData = useCallback(async () => {
    if (!hasGuestData()) return;
    try {
      const guestData = getAllGuestData();
      const feedStatuses = guestData.feedStatuses ?? {};

      // Resolve the visitor's UI locale so the backend seeds the matching demo
      // creators (FR vs EN). AuthProvider sits above I18nProvider in the tree,
      // so we read the persisted locale directly instead of via useTranslation,
      // mirroring I18nProvider's own resolution (localStorage → browser detect).
      const storedLocale = localStorage.getItem('locale');
      const locale: 'fr' | 'en' =
        storedLocale === 'fr' || storedLocale === 'en'
          ? storedLocale
          : detectBrowserLanguage();

      await migrateGuestMutation({ feedStatuses, locale });
      clearAllGuestData();
    } catch (err) {
      console.error('[auth] Guest data migration failed:', err);
    }
  }, [migrateGuestMutation]);

  // Migrate guest data when user signs in
  useEffect(() => {
    if (userId && hasGuestData()) {
      migrateGuestData();
    }
  }, [userId, migrateGuestData]);

  const value: AuthContextValue = {
    user: session?.user
      ? {
          id: session.user.id,
          email: session.user.email,
          emailVerified: session.user.emailVerified,
          name: session.user.name ?? undefined,
          image: session.user.image ?? undefined,
        }
      : null,
    tier: (profile?.tier as UserTier) ?? 'free',
    summaryCount: profile?.summaryCount ?? 0,
    uiLocale: (profile?.uiLocale as UiLocale) ?? 'auto',
    loading,
    // Until there is an answer, the last one holds rather than "guest". Callers
    // that gate a redirect on a *confirmed* session wait for `loading` to end.
    isGuest: loading ? !signedIn : !session?.user,
    sessionUnreachable: loading && signedIn && retries >= RETRIES_BEFORE_NOTICE,
    refreshAuth: async () => {
      // With Convex reactive queries, profile auto-updates when data changes.
      // Session can be refreshed via Better Auth if needed.
    },
  };

  return <AuthContext value={value}>{children}</AuthContext>;
}

/**
 * Hook to access auth state. Must be used within an AuthProvider.
 */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
