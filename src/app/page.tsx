import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { preloadAuthQuery, fetchAuthQuery } from '@/lib/auth-server';
import { api } from '../../convex/_generated/api';
import { detectHeaderLanguage } from '@/lib/i18n/detect';
import FeedRouter from '@/components/feed/FeedRouter';

const META = {
  fr: {
    title: 'FeedMind : lis YouTube',
    description:
      'Chaque jour, un mail résume les nouvelles vidéos de tes créateurs YouTube. Gratuit pour 3 créateurs, sans carte bancaire.',
  },
  en: {
    title: 'FeedMind: read YouTube',
    description:
      "Every day, one email sums up your YouTube creators' new videos. Free for 3 creators, no credit card.",
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const lang = detectHeaderLanguage(requestHeaders.get('accept-language')) === 'fr' ? 'fr' : 'en';
  const { title, description } = META[lang];
  return {
    title,
    description,
    openGraph: { title, description, type: 'website' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

export default async function FeedPage() {
  // Pre-resolve the user's profile server-side so authenticated users don't
  // see a Convex-loading spinner on hard reload. Guests skip this entirely
  // (FeedRouter renders LandingPage as soon as it sees no user).
  //
  // Both reads are an optimisation: on failure the page still renders and the
  // client's live query takes over. But the failure is logged, because a
  // silent `.catch(() => null)` here is what hid a production bug for months.
  // `unstable_rethrow` lets Next's own control-flow errors (dynamic rendering
  // bail-out from reading headers) through instead of logging them.
  const currentUser = await fetchAuthQuery(api.auth.getCurrentUser, {}).catch((err) => {
    unstable_rethrow(err);
    console.error('[FeedPage] getCurrentUser failed:', err);
    return null;
  });

  const preloadedProfile = currentUser
    ? await preloadAuthQuery(api.users.getProfile, {
        userId: currentUser.userId,
      }).catch((err) => {
        unstable_rethrow(err);
        console.error('[FeedPage] Profile preload failed:', err);
        return null;
      })
    : null;

  return <FeedRouter preloadedProfile={preloadedProfile} />;
}
