'use client';

import { useMemo } from 'react';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import { DayHeader } from '@/components/feed/day-groups';
import { TimeBar } from '@/components/feed/TimeBar';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { glue } from '@/lib/feed/typography';
import { groupByDay } from '@/lib/feed/time';
import { useTranslation } from '@/lib/i18n';

/** What an account gives, beside the form that creates it: a real day of the feed. */
export function FeedPreview() {
  const { locale } = useTranslation();
  const day = useMemo(() => {
    const { videos } = getLandingShot(locale === 'fr' ? 'fr' : 'en');
    return groupByDay(videos.slice(0, 2))[0];
  }, [locale]);

  return (
    <div className="mx-auto w-full max-w-140">
      <DayHeader day={day} />
      <div className="divide-y divide-border *:py-lg">
        {day.videos.map((video) => (
          <article key={video.id} className="space-y-sm">
            <p className="flex items-center gap-xs text-title-sm text-foreground">
              <ChannelAvatar src={video.channel_thumbnail} name={video.channel_name} className="size-6" />
              {video.channel_name}
            </p>
            <h3 className="text-title-xl text-foreground text-balance">{glue(video.title)}</h3>
            <p className="text-body-lg text-soft-foreground text-pretty">{glue(video.takeaway ?? '')}</p>
            <TimeBar readingMinutes={video.reading_minutes} durationSeconds={video.duration_seconds} />
          </article>
        ))}
      </div>
    </div>
  );
}
