'use client';

import { useTranslation } from '@/lib/i18n';
import { Heart, Copy, Check, Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SummaryMarkdown } from '@/components/summary/SummaryMarkdown';
import { SummarySkeleton } from '@/components/summary/SummarySkeleton';
import { SummaryProblem } from '@/components/feed/SummaryProblem';
import type { SummarizeError } from '@/hooks/useSummarize';
import type { Summary } from '@/types';

/**
 * The feed's summary reading experience, minus the Radix shell — `SummaryDialog`
 * mounts these pieces inside its dialog.
 *
 * What a summary *looks like* is not here: that lives in `components/summary/`
 * and is shared with the public page reached from a digest email. What is here
 * is what only the feed has — the streaming state machine around the fetch, and
 * the export actions, which need an account.
 */

type T = ReturnType<typeof useTranslation>['t'];

/** Shared summary content block (error / loading / streaming / final) */
export function SummaryContent({
  error,
  onRetry,
  isLoading,
  isStreaming,
  streamedContent,
  summary,
  isBusy,
}: {
  error: SummarizeError | null;
  onRetry?: () => void;
  isLoading: boolean;
  isStreaming: boolean;
  streamedContent: string;
  summary: Summary | null;
  isBusy: boolean;
}) {
  const { t } = useTranslation();
  const waiting = isLoading || (isStreaming && !streamedContent);

  return (
    <>
      {error && <SummaryProblem error={error} onRetry={onRetry} />}
      <p role="status" className="sr-only">{waiting ? t('summary.loading') : ''}</p>
      {waiting && <SummarySkeleton />}
      {isStreaming && streamedContent && <SummaryMarkdown content={streamedContent} streaming />}
      {summary && !isBusy && <SummaryMarkdown content={summary.content} />}
    </>
  );
}

/** Keep it, copy it, take it away. Words from 640px; the icon alone on a phone. */
export function SummaryActions({
  isGuest,
  isFavorite,
  copied,
  onFavorite,
  onCopy,
  onDownloadMarkdown,
  onDownloadPdf,
  t,
}: {
  isGuest: boolean;
  isFavorite: boolean;
  copied: boolean;
  onFavorite: () => void;
  onCopy: () => void;
  onDownloadMarkdown: () => void;
  onDownloadPdf: () => void;
  t: T;
}) {
  const favorite = isFavorite ? t('feed.removeFavorite') : t('feed.addFavorite');
  const copy = copied ? t('export.copied') : t('export.copy');

  return (
    <div className="flex items-center">
      {!isGuest && (
        <Button variant="ghost" onClick={onFavorite} aria-pressed={isFavorite} aria-label={favorite}>
          <Heart className={isFavorite ? 'fill-destructive text-destructive' : undefined} />
          <span className="hidden sm:inline">{favorite}</span>
        </Button>
      )}
      <Button variant="ghost" onClick={onCopy} aria-label={copy}>
        {copied ? <Check className="text-success" /> : <Copy />}
        <span className="hidden sm:inline">{copy}</span>
      </Button>
      <Button variant="ghost" onClick={onDownloadMarkdown}>
        <Download />
        MD
      </Button>
      <Button variant="ghost" onClick={onDownloadPdf}>
        <Download />
        PDF
      </Button>
    </div>
  );
}
