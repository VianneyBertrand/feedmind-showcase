'use client';

import { useTranslation } from '@/lib/i18n';
import { Video, Check, Heart, Loader2, AlertCircle, Mail, Pause } from 'lucide-react';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { TimeBar } from '@/components/feed/TimeBar';
import { PlayBadge } from '@/components/summary/PlayBadge';
import { ROW_GRID, ROW_THUMBNAIL } from '@/lib/feed/layout';
import { daysAgo, formatClock } from '@/lib/feed/time';
import { glue } from '@/lib/feed/typography';
import { cn } from '@/lib/utils';
import type { FeedVideo } from '@/hooks/useFeed';

/**
 * Purely presentational feed tile — no hooks beyond i18n, no data fetching, no
 * dialogs. `FeedVideoCard` wraps it with the summarize/favorite behaviour, and
 * the landing clip films it with frozen fixtures, so the marketing shot IS the
 * product tile rather than a lookalike.
 *
 * One layout, driven by the width of the row and not of the window (container
 * queries): see `ROW_GRID`.
 */

type T = ReturnType<typeof useTranslation>['t'];

function Thumbnail({ video, onPlay, label }: { video: FeedVideo; onPlay: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onPlay();
      }}
      aria-label={label}
      className={cn(
        ROW_THUMBNAIL,
        'relative block aspect-video w-full cursor-pointer overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
      )}
    >
      {video.thumbnail_url ? (
        <img src={video.thumbnail_url} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Video className="size-5 text-muted-foreground" />
        </span>
      )}
      <PlayBadge />
    </button>
  );
}

/**
 * Tile summary preview — one of four states derived server-side:
 * ready (the takeaway), processing ("Résumé en cours…"), failed
 * ("Résumé indisponible"), onRequest ("Résumé sur demande"). Nothing is being processed for an account whose
 * email is not checked: the tile says what it is waiting for instead. Kept muted (never destructive): a feed shouldn't
 * shout.
 */
function SummaryPreview({
  video,
  needsEmailCheck,
  className,
  t,
}: {
  video: FeedVideo;
  needsEmailCheck: boolean;
  className: string;
  t: T;
}) {
  if (video.summary_state === 'ready' && video.takeaway) {
    return <p className={cn('max-w-[68ch] text-body-lg text-soft-foreground text-pretty', className)}>{glue(video.takeaway)}</p>;
  }

  const [Icon, text] =
    video.summary_state === 'failed' ? ([AlertCircle, 'feed.summaryUnavailable'] as const)
    : needsEmailCheck ? ([Mail, 'feed.summaryNeedsEmail'] as const)
    : video.summary_state === 'onRequest' ? ([Pause, 'feed.summaryOnRequest'] as const)
    : ([Loader2, 'feed.summaryProcessing'] as const);
  return (
    <p className={cn('flex items-center gap-xs text-body-lg text-muted-foreground', className)}>
      <Icon className={cn('size-4 shrink-0', Icon === Loader2 && 'animate-spin')} />
      {t(text)}
    </p>
  );
}

function publishedLabel(iso: string, t: T, locale: string): string {
  const date = new Date(iso);
  if (daysAgo(date) > 0) return t('feed.atTime', { time: formatClock(iso, locale) });
  const hours = Math.floor((Date.now() - date.getTime()) / 3_600_000);
  return t('feed.hoursAgo', { count: Math.max(1, hours) });
}

function MetaRow({ video, t, locale }: { video: FeedVideo; t: T; locale: string }) {
  return (
    <div className="col-span-full flex items-center gap-xs text-body text-muted-foreground @[600px]:col-span-1">
      <ChannelAvatar src={video.channel_thumbnail} name={video.channel_name} className="size-6" />
      <span className="truncate text-title-sm text-foreground">{video.channel_name}</span>
      {video.published_at && <span className="shrink-0">{publishedLabel(video.published_at, t, locale)}</span>}
      {video.status === 'summarized' && (
        <Check className="size-4 shrink-0 text-muted-foreground" aria-label={t('feed.summaryRead')} />
      )}
      {video.is_favorite && (
        <Heart
          className="size-4 shrink-0 fill-destructive text-destructive"
          aria-label={t('feed.removeFavorite')}
        />
      )}
    </div>
  );
}

interface FeedVideoCardVisualProps extends React.HTMLAttributes<HTMLElement> {
  video: FeedVideo;
  onPlay: () => void;
  /**
   * Opens the summary. Carried by the title, not by the tile: a tile with
   * `role="button"` wrapped the play button in a second, nameless button.
   * Without it the title is plain text.
   */
  onOpen?: () => void;
  /** This account must confirm its address before we pay for a summary. */
  needsEmailCheck?: boolean;
  /** Overlays rendered on top of the card (loading spinner in the live tile). */
  children?: React.ReactNode;
}

export default function FeedVideoCardVisual({
  video,
  onPlay,
  onOpen,
  needsEmailCheck = false,
  className,
  children,
  ...rest
}: FeedVideoCardVisualProps) {
  const { t, locale } = useTranslation();

  return (
    <article className={cn('group relative @container', className)} {...rest}>
      <div className={ROW_GRID}>
        <MetaRow video={video} t={t} locale={locale} />

        <h3
          className={cn(
            'min-w-0 text-title-xl text-pretty underline-offset-4 group-hover:underline group-hover:decoration-1',
            // Already opened: still there, no longer calling.
            video.status === 'summarized' ? 'text-muted-foreground' : 'text-foreground',
          )}
        >
          {onOpen ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpen();
              }}
              className="block cursor-pointer rounded-sm text-left text-pretty focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring"
            >
              {glue(video.title)}
            </button>
          ) : (
            glue(video.title)
          )}
        </h3>

        <Thumbnail video={video} onPlay={onPlay} label={t('feed.playVideo')} />

        <SummaryPreview video={video} needsEmailCheck={needsEmailCheck} t={t} className="col-span-full @[600px]:col-span-1" />

        <div className="col-span-full mt-xxs @[600px]:col-span-1">
          <TimeBar readingMinutes={video.reading_minutes} durationSeconds={video.duration_seconds} />
        </div>
      </div>

      {children}
    </article>
  );
}
