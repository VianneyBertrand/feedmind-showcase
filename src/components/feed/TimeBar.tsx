'use client';

import { useTranslation } from '@/lib/i18n';
import { formatVideoLength } from '@/lib/feed/time';

/**
 * What a video asks for against what its summary asks for, drawn to scale.
 *
 * The full width is the length of the video, the coloured part the reading time
 * of its summary. It is a measure, so it is never approximated: without a known
 * length there is no bar, and without a summary there is nothing to colour.
 *
 * One line: reading time, bar, length. The two numbers sit at the two ends of
 * what they measure.
 */
export function TimeBar({
  readingMinutes,
  durationSeconds,
}: {
  readingMinutes: number | null;
  durationSeconds: number | null;
}) {
  const { t, locale } = useTranslation();
  if (readingMinutes === null && durationSeconds === null) return null;

  const share =
    readingMinutes !== null && durationSeconds
      ? Math.min(100, (readingMinutes * 6000) / durationSeconds)
      : null;
  const length = durationSeconds ? formatVideoLength(durationSeconds, locale) : null;

  return (
    <p className="flex items-center gap-sm text-body text-muted-foreground tabular-nums">
      {readingMinutes !== null && (
        <span className="shrink-0 text-title-sm text-time">{t('feed.readTime', { count: readingMinutes })}</span>
      )}
      {share !== null && <TimeTrack share={share} className="h-1 flex-1" />}
      {length && (
        <span className="shrink-0">
          <span className="sr-only">{t('feed.videoLength')} </span>
          {length}
        </span>
      )}
    </p>
  );
}

/** The bar alone. `share` is the reading time in percent of the video. */
export function TimeTrack({ share, className }: { share: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`block overflow-hidden rounded-full bg-time-track ${className ?? ''}`}>
      {/* Data-driven width: the ratio is the information. */}
      <span className="block h-full min-w-1.5 rounded-full bg-time" style={{ width: `${share}%` }} />
    </span>
  );
}
