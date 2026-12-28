import { notFound, unstable_rethrow } from 'next/navigation';
import { headers } from 'next/headers';
import type { Metadata } from 'next';
import { fetchQuery } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import { fetchAuthQuery } from '@/lib/auth-server';
import { PublicSummaryView } from '@/components/PublicSummaryView';
import { stripTldr } from '@/lib/summary/strip-tldr';
import { translations, type Locale } from '@/lib/i18n/translations';
import { internalSecret } from '@/lib/internal-secret';
import { decodeRouteToken } from '@/lib/summary/route-token';
import { verifySummaryToken } from '../../../../convex/lib/signedToken';

interface PageProps {
  params: Promise<{ token: string }>;
}

/**
 * Resolve the route param.
 *
 * The param is an HMAC-signed token minted by the digest cron, not a raw video
 * ID. It used to be the latter, which made every video in the database
 * publicly readable at a guessable address — the page is `noindex`, but that
 * only keeps it out of search results, it does not make it unreachable.
 * An unsigned or tampered token is indistinguishable from a missing page.
 *
 * The param goes through `decodeRouteToken` because Next.js does not deliver it
 * in the same form to both callers below: the page component gets the separator
 * still percent-encoded (`videoId%3Ahmac`), `generateMetadata` gets it decoded.
 * Verifying the raw param therefore 404'd every digest link while the metadata
 * pass resolved the very same video.
 */
async function resolveAsVideoId(token: string): Promise<{ videoId: string } | null> {
  const videoId = verifySummaryToken(decodeRouteToken(token));
  if (!videoId) return null;

  const video = await fetchQuery(api.videos.getByVideoId, { videoId });
  if (!video) return null;
  return { videoId: video.videoId };
}

/**
 * Language for this page.
 *
 * This link is reached from a digest email, so the reader almost always has an
 * account — their own `uiLocale` is the truest signal and beats any guess.
 * Falls back to Accept-Language for a link that was forwarded to someone else,
 * since the page is publicly reachable by design.
 *
 * Previously this read a `language` field that was hardcoded to 'auto' and then
 * compared against 'fr' — never equal, so the page was always English no matter
 * who opened it.
 */
async function resolveReaderLocale(): Promise<Locale> {
  // Failures fall back to Accept-Language below, but are logged: a silent
  // `.catch(() => null)` is what hid a production bug for months.
  // `unstable_rethrow` lets Next's own control-flow errors through.
  const currentUser = await fetchAuthQuery(api.auth.getCurrentUser, {}).catch((err) => {
    unstable_rethrow(err);
    console.error('[PublicSummaryPage] getCurrentUser failed:', err);
    return null;
  });

  if (currentUser) {
    const profile = await fetchAuthQuery(api.users.getProfile, {
      userId: currentUser.userId,
    }).catch((err) => {
      unstable_rethrow(err);
      console.error('[PublicSummaryPage] getProfile failed:', err);
      return null;
    });
    const uiLocale = profile?.uiLocale;
    if (uiLocale === 'fr' || uiLocale === 'en') return uiLocale;
  }

  const acceptLanguage = (await headers()).get('accept-language') ?? '';
  return acceptLanguage.toLowerCase().startsWith('fr') ? 'fr' : 'en';
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const resolved = await resolveAsVideoId(token);

  if (!resolved) {
    return { robots: { index: false, follow: false } };
  }

  const video = await fetchQuery(api.videos.getByVideoId, { videoId: resolved.videoId });

  return {
    title: video ? `${video.title} — FeedMind` : 'Summary — FeedMind',
    robots: { index: false, follow: false },
  };
}

export default async function PublicSummaryPage({ params }: PageProps) {
  const { token } = await params;
  const resolved = await resolveAsVideoId(token);

  if (!resolved) {
    notFound();
  }

  // Get video metadata
  const video = await fetchQuery(api.videos.getByVideoId, { videoId: resolved.videoId });

  if (!video) {
    notFound();
  }

  // Get creator name
  const creator = await fetchQuery(api.creators.getByChannelId, { channelId: video.channelId });

  const summaryData = await fetchQuery(api.cache.summaries.getByVideoId, {
    videoId: resolved.videoId,
    depth: 'rapide',
    secret: internalSecret(),
  });

  const locale: Locale = await resolveReaderLocale();

  return (
    <PublicSummaryView
      title={video.title}
      creator={creator?.channelName ?? translations[locale].publicSummary.unknownCreator}
      creatorAvatarUrl={creator?.channelThumbnail ?? null}
      videoId={video.videoId}
      thumbnailUrl={video.thumbnailUrl ?? null}
      durationSeconds={video.durationSeconds ?? null}
      summaryContent={summaryData ? readSummaryBody(summaryData.summary) : null}
      locale={locale}
    />
  );
}

/**
 * The displayable body of a stored summary row.
 *
 * Render surfaces read `content`. `rawContent` is the fallback for rows written
 * before the server-side split existed — reading it by preference is what put
 * the TL;DR on screen twice, since it restates the narrative it sits under.
 */
function readSummaryBody(stored: string): string {
  try {
    const parsed = JSON.parse(stored);
    return parsed.content || stripTldr(parsed.rawContent || '') || stored;
  } catch {
    // Expected for legacy rows stored as plain text rather than JSON: the
    // stored string is itself the body.
    return stored;
  }
}
