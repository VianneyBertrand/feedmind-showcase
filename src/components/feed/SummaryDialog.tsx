'use client';

import { useState, useCallback } from 'react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/lib/i18n';
import {
  copySummaryToClipboard,
  formatSummaryAsMarkdown,
  downloadAsFile,
  generateFilename,
} from '@/lib/export';
import { XIcon } from 'lucide-react';
import { useAuth } from '@/lib/auth/context';
import { useAuthGate } from '@/hooks/useAuthGate';
import { SummaryContent, SummaryActions } from '@/components/feed/SummaryView';
import { SummaryHeader } from '@/components/summary/SummaryHeader';
import { Button } from '@/components/ui/button';
import type { FeedAction, FeedVideo } from '@/hooks/useFeed';
import type { SummarizeError } from '@/hooks/useSummarize';
import type { Summary } from '@/types';

interface SummaryDialogProps {
  open: boolean;
  onClose: () => void;
  video: FeedVideo;
  summary: Summary | null;
  isLoading: boolean;
  isStreaming: boolean;
  streamedContent: string;
  error: SummarizeError | null;
  /** Asks for the summary again after a failure. */
  onRetry?: () => void;
  onAction: (videoId: string, action: FeedAction) => Promise<boolean>;
}

export default function SummaryDialog({
  open,
  onClose,
  video,
  summary,
  isLoading,
  isStreaming,
  streamedContent,
  error,
  onRetry,
  onAction,
}: SummaryDialogProps) {
  const { t } = useTranslation();
  const { isGuest } = useAuth();
  const { gate } = useAuthGate();
  const [copied, setCopied] = useState(false);
  const isBusy = isLoading || isStreaming;

  const exportMeta = {
    title: video.title,
    creatorName: video.channel_name,
    creatorThumbnail: video.channel_thumbnail,
  };

  const handleCopy = useCallback(async () => {
    if (!summary) return;
    const success = await copySummaryToClipboard(summary, exportMeta);
    if (success) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, video.title, video.channel_name, video.channel_thumbnail]);

  const handleDownloadMarkdown = useCallback(() => {
    if (!summary) return;
    const markdown = formatSummaryAsMarkdown(summary, exportMeta);
    const filename = generateFilename(summary.videoId, 'md');
    downloadAsFile(markdown, filename, 'text/markdown');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, video.title, video.channel_name, video.channel_thumbnail]);

  const handleDownloadPdf = useCallback(async () => {
    if (!summary) return;
    const { downloadSummaryAsPdf } = await import('@/lib/export/pdf');
    await downloadSummaryAsPdf(summary, exportMeta);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary, video.title, video.channel_name, video.channel_thumbnail]);

  const handleFavorite = useCallback(async () => {
    if (!gate('favorite')) return;
    await onAction(video.video_id, 'favorite');
  }, [gate, onAction, video.video_id]);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => { if (!o) onClose(); }}
    >
      <DialogContent
        variant="reader"
        showCloseButton={false}
        aria-describedby={undefined}
        // On the panel, not on its first button: a ring on "close" reads as a
        // choice. Without any focus, a keyboard stayed on the page behind.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
      >
        {/* The actions stay on screen while the text scrolls under them. */}
        <div className="flex h-15 shrink-0 items-center justify-between border-b border-border px-xs sm:px-md">
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label={t('summary.close')}>
              <XIcon />
            </Button>
          </DialogClose>
          {summary && !isBusy && (
            <SummaryActions
              isGuest={isGuest}
              isFavorite={video.is_favorite}
              copied={copied}
              onFavorite={handleFavorite}
              onCopy={handleCopy}
              onDownloadMarkdown={handleDownloadMarkdown}
              onDownloadPdf={handleDownloadPdf}
              t={t}
            />
          )}
        </div>

        <div data-summary-scroll className="flex-1 overflow-y-auto overscroll-contain">
          <article className="mx-auto max-w-170 px-md pt-lg pb-section sm:px-lg sm:pt-xl">
            <SummaryHeader
              title={video.title}
              creator={video.channel_name}
              creatorAvatarUrl={video.channel_thumbnail}
              videoId={video.video_id}
              thumbnailUrl={video.thumbnail_url}
              readingMinutes={video.reading_minutes}
              durationSeconds={video.duration_seconds}
              renderTitle={(props) => <DialogTitle {...props} />}
            />
            <div className="mt-lg">
              <SummaryContent error={error} onRetry={onRetry} isLoading={isLoading} isStreaming={isStreaming} streamedContent={streamedContent} summary={summary} isBusy={isBusy} />
            </div>
          </article>
        </div>
      </DialogContent>
    </Dialog>
  );
}
