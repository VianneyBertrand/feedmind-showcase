'use client';

import { useState } from 'react';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { PlayBadge } from '@/components/summary/PlayBadge';
import { TimeBar } from '@/components/feed/TimeBar';
import { glue } from '@/lib/feed/typography';
import { useTranslation } from '@/lib/i18n';

interface SummaryHeaderProps {
  title: string;
  creator: string;
  creatorAvatarUrl: string | null;
  videoId: string;
  thumbnailUrl: string | null;
  readingMinutes: number | null;
  durationSeconds: number | null;
  /** False where the video is already shown at full size next to the summary. */
  showVideo?: boolean;
  /** The title element: a dialog names itself with it, a page makes it its h1. */
  renderTitle: (props: { className: string; children: string }) => React.ReactNode;
}

/**
 * The top of a summary: who, what, how long, and the video itself.
 *
 * Laid out like the row of the feed it was opened from. The video plays in
 * place: reading first, and watching when it deserves it, on one page.
 */
export function SummaryHeader({
  title,
  creator,
  creatorAvatarUrl,
  videoId,
  thumbnailUrl,
  readingMinutes,
  durationSeconds,
  showVideo = true,
  renderTitle,
}: SummaryHeaderProps) {
  const { t } = useTranslation();
  const [playing, setPlaying] = useState(false);

  return (
    <header>
      {playing && (
        <iframe
          src={`https://www.youtube.com/embed/${videoId}?autoplay=1`}
          title={title}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="mb-lg aspect-video w-full rounded-lg bg-muted"
        />
      )}

      <div className={playing || !showVideo ? undefined : 'grid grid-cols-[minmax(0,1fr)_116px] gap-md sm:grid-cols-[minmax(0,1fr)_192px] sm:gap-lg'}>
        <div className="min-w-0">
          <p className="flex items-center gap-xs text-title-sm text-foreground">
            <ChannelAvatar src={creatorAvatarUrl} name={creator} className="size-6" />
            {creator}
          </p>
          {renderTitle({
            className: 'mt-sm text-left text-title-xl text-foreground text-pretty sm:text-display-md',
            children: glue(title),
          })}
        </div>
        {!playing && showVideo && (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            aria-label={t('feed.playVideo')}
            className="relative aspect-video w-full cursor-pointer self-start overflow-hidden rounded-lg bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {thumbnailUrl && <img src={thumbnailUrl} alt="" className="size-full object-cover" />}
            <PlayBadge />
          </button>
        )}
      </div>

      <div className="mt-lg border-b border-border pb-lg">
        <TimeBar readingMinutes={readingMinutes} durationSeconds={durationSeconds} />
      </div>
    </header>
  );
}
