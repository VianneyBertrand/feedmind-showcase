'use client';

import { TimeTrack } from '@/components/feed/TimeBar';
import { useTranslation } from '@/lib/i18n';
import { dayTotals, daysAgo, formatMinutes, type FeedDay } from '@/lib/feed/time';

/** The day, and what it asks of you: the same bar as a video, for the day's total. */
export function DayHeader({ day }: { day: FeedDay }) {
  const { t, locale } = useTranslation();
  const { reading, video } = dayTotals(day.videos);

  const label = () => {
    if (!day.date) return t('feed.older');
    const ago = daysAgo(day.date);
    if (ago <= 0) return t('feed.today');
    if (ago === 1) return t('feed.yesterday');
    const sameYear = day.date.getFullYear() === new Date().getFullYear();
    const text = day.date.toLocaleDateString(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      ...(sameYear ? {} : { year: 'numeric' }),
    });
    return text.charAt(0).toUpperCase() + text.slice(1);
  };

  return (
    <header>
      <div className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xxs">
        <h2 className="text-display-md text-foreground text-balance lg:text-display-lg">{label()}</h2>
        {reading > 0 && (
          <p className="text-body-lg text-muted-foreground">
            <span className="text-time">{t('feed.readTime', { count: reading })}</span>
            {video !== null && ` ${t('feed.ofVideo', { duration: formatMinutes(video, locale) })}`}
          </p>
        )}
      </div>
      {reading > 0 && video !== null ? (
        <TimeTrack share={Math.min(100, (reading * 100) / video)} className="mt-md h-1.5" />
      ) : (
        <div className="mt-md h-px bg-border" />
      )}
    </header>
  );
}
