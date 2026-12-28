'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { useConvexAuth, useQuery, useMutation, usePreloadedQuery, type Preloaded } from 'convex/react';
import { ConvexError } from 'convex/values';
import { api } from '../../../convex/_generated/api';
import { ACCOUNT_GONE } from '../../../convex/lib/auth';
import { useAuth } from '@/lib/auth/context';
import { detectBrowserLanguage } from '@/lib/i18n/detect';
import { FeedPageSkeleton } from './FeedSkeleton';

// Code-split: the landing page and the authed feed (Convex live queries,
// dialog stack) ship as separate chunks so guests don't download the authed
// bundle and vice versa.
const AuthFeedClient = dynamic(() => import('./AuthFeedClient'), {
  ssr: false,
  loading: () => <FeedPageSkeleton />,
});
// Split out of the authed bundle, but server-rendered: for a logged-out
// visitor the landing IS the page, so it has to be in the first HTML payload
// rather than waiting on a client chunk.
const LandingPage = dynamic(() => import('../landing/LandingPage'));

type Profile = ReturnType<typeof useQuery<typeof api.users.getProfile>>;
type FeedRouterProps = {
  preloadedProfile?: Preloaded<typeof api.users.getProfile> | null;
};

// Two leaf hooks-wrappers so we never call usePreloadedQuery conditionally
// (rules of hooks). The parent picks one based on whether the server gave us
// a preload.
function PreloadedProfileBridge({
  preload,
  render,
}: {
  preload: Preloaded<typeof api.users.getProfile>;
  render: (profile: Profile) => React.ReactNode;
}) {
  const profile = usePreloadedQuery(preload);
  return <>{render(profile as Profile)}</>;
}

function LiveProfileBridge({
  userId,
  render,
}: {
  userId: string | null;
  render: (profile: Profile) => React.ReactNode;
}) {
  const profile = useQuery(api.users.getProfile, userId ? { userId } : 'skip');
  return <>{render(profile)}</>;
}

export default function FeedRouter({ preloadedProfile }: FeedRouterProps = {}) {
  const renderBody = (profile: Profile) => (
    <FeedRouterBody profile={profile} />
  );

  if (preloadedProfile) {
    return <PreloadedProfileBridge preload={preloadedProfile} render={renderBody} />;
  }
  return <LiveProfileBridge userId={null} render={renderBody} />;
}

function FeedRouterBody({ profile: profileProp }: { profile: Profile }) {
  const { user, isGuest, loading } = useAuth();
  const router = useRouter();

  // Live useQuery as a fallback when the parent didn't preload (e.g. a guest
  // who just signed in client-side and the user becomes available now).
  const livedProfile = useQuery(
    api.users.getProfile,
    user && profileProp === undefined ? { userId: user.id } : 'skip'
  );
  // `null` is an answer (no profile yet), not a missing one: `??` would drop it
  // for the skipped live query and leave a new account on the skeleton forever.
  const profile = profileProp !== undefined ? profileProp : livedProfile;

  const createProfile = useMutation(api.users.createProfile);
  // Better Auth knows the session a moment before the Convex connection does.
  const { isAuthenticated } = useConvexAuth();
  // True once this account has a profile, or one is on its way. A profile that
  // then disappears was deleted by its owner, who is being signed out.
  const hasProfileRef = useRef(false);

  // Auto-create profile on first sign-in + redirect to onboarding
  useEffect(() => {
    if (loading) return;
    if (!user) {
      hasProfileRef.current = false;
      return;
    }

    // Profile still loading from Convex
    if (profile === undefined) return;

    // No profile yet: create one
    if (profile === null) {
      if (hasProfileRef.current || !isAuthenticated) return;
      hasProfileRef.current = true;
      createProfile({ uiLocale: detectBrowserLanguage() })
        .catch((err) => {
          if (err instanceof ConvexError && err.data === ACCOUNT_GONE) {
            // Deleted from another device: a full load drops the old session.
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign('/');
            return;
          }
          console.error('[FeedRouter] Profile creation failed:', err);
          hasProfileRef.current = false;
        });
      return;
    }

    hasProfileRef.current = true;
    // Profile exists but onboarding not completed
    if (profile.onboardingCompleted !== true) {
      router.push('/onboarding');
    }
  }, [loading, user, profile, isAuthenticated, createProfile, router]);

  // Guests first: `isGuest` is seeded from the server's read of the session
  // cookie, so this is already right on the first paint. Testing `loading`
  // ahead of it used to hand logged-out visitors a feed skeleton — the wrong
  // skeleton entirely — for as long as the session refetch took.
  if (isGuest) {
    return <LandingPage />;
  }

  // Signed in, but the session (and with it the profile) is still resolving.
  if (loading || !user) {
    return <FeedPageSkeleton />;
  }

  // Waiting for profile to load or be created
  if (profile === undefined || profile === null) {
    return <FeedPageSkeleton />;
  }

  // Onboarding redirect in progress
  if (profile.onboardingCompleted !== true) {
    return null;
  }

  return <AuthFeedClient />;
}
