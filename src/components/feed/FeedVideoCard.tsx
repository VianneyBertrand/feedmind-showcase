'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';
import { useSummarize } from '@/hooks/useSummarize';
import { Loader2 } from 'lucide-react';
import type { FeedVideo, FeedAction } from '@/hooks/useFeed';
import FeedVideoCardVisual from '@/components/feed/FeedVideoCardVisual';
import SummaryDialog from '@/components/feed/SummaryDialog';
import VideoPlayerDialog from '@/components/feed/VideoPlayerDialog';
import type { Summary } from '@/types';

interface FeedVideoCardProps {
  video: FeedVideo;
  onAction: (videoId: string, action: FeedAction) => Promise<boolean>;
  /** The summary, when the page already has it (the demo): nothing is fetched nor generated. */
  givenSummary?: Summary;
}

export default function FeedVideoCard({
  video,
  onAction,
  givenSummary,
}: FeedVideoCardProps) {
  const [expanded, setExpanded] = useState(false);
  const { user } = useAuth();
  const { t } = useTranslation();

  const { summarize, fetchCached, summary, isLoading, isStreaming, streamedContent, error, reset } =
    useSummarize();

  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [cardLoading, setCardLoading] = useState(false);

  const isSummarized = video.status === 'summarized';

  const handleCardClick = async () => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    reset();

    if (givenSummary) {
      setExpanded(true);
    } else {
      // Try cached summary first
      setCardLoading(true);
      const wasCached = await fetchCached(video.video_id, 'rapide');
      setCardLoading(false);
      setExpanded(true);
      if (!wasCached) summarize(video.video_id, 'combined', 'rapide');
    }

    if (!isSummarized) {
      onAction(video.video_id, 'summarize');
    }
  };

  const closedByBackRef = useRef(false);

  const handleClose = useCallback(() => {
    if (!closedByBackRef.current && history.state?.summaryDialog) {
      history.back();
    }
    closedByBackRef.current = false;
    setExpanded(false);
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    resetTimerRef.current = setTimeout(() => {
      reset();
    }, 250);
  }, [reset]);

  // Browser back closes the dialog instead of navigating away
  useEffect(() => {
    if (!expanded) return;
    history.pushState({ summaryDialog: true }, '');
    const onPopState = () => {
      closedByBackRef.current = true;
      handleClose();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, [expanded, handleClose]);

  const [playerOpen, setPlayerOpen] = useState(false);

  const openSummary = () => {
    if (!cardLoading) handleCardClick();
  };

  return (
    <>
      <FeedVideoCardVisual
        video={video}
        needsEmailCheck={user !== null && !user.emailVerified}
        onPlay={() => setPlayerOpen(true)}
        onOpen={openSummary}
        className="cursor-pointer"
        // For pointers only: clicking anywhere on the tile is a convenience.
        // Keyboard and screen readers go through the title and play buttons.
        onClick={openSummary}
      >
        {cardLoading && (
          <div role="status" className="absolute inset-0 z-20 flex items-center justify-center bg-background/60">
            <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">{t('summary.loading')}</span>
          </div>
        )}
      </FeedVideoCardVisual>

      <SummaryDialog
        open={expanded}
        onClose={handleClose}
        video={video}
        summary={givenSummary ?? summary}
        isLoading={isLoading}
        isStreaming={isStreaming}
        streamedContent={streamedContent}
        error={error}
        onRetry={() => summarize(video.video_id, 'combined', 'rapide')}
        onAction={onAction}
      />

      <VideoPlayerDialog
        open={playerOpen}
        onOpenChange={(open) => {
          if (!open) setPlayerOpen(false);
        }}
        videoId={video.video_id}
        title={video.title}
        channelName={video.channel_name}
      />
    </>
  );
}
