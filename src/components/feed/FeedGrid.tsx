'use client';

import FeedVideoCard from '@/components/feed/FeedVideoCard';
import { DayHeaderSkeleton, FeedCardSkeleton } from '@/components/feed/FeedSkeleton';
import { DayHeader } from '@/components/feed/day-groups';
import { groupByDay } from '@/lib/feed/time';
import type { FeedVideo, FeedAction } from '@/hooks/useFeed';
import type { Summary } from '@/types';

/**
 * The feed's list, in one place: signed-in feed, demo, search results, skeleton.
 *
 * One column: a day is read from top to bottom, and rows of one width make the
 * time bars comparable. Two columns left uneven holes between tiles.
 */

/** 32px on each side of the line between two videos, 24 on a phone. */
const LIST = 'divide-y divide-border *:py-lg md:*:py-xl';

/** Two days are twice as far apart as two videos. */
const DAYS = 'space-y-xxl md:space-y-section';

type OnAction = (videoId: string, action: FeedAction) => Promise<boolean>;

interface FeedListProps {
  videos: FeedVideo[];
  onAction: OnAction;
  /** Summaries already in the page, by video id (the demo). The others are fetched. */
  summaries?: Record<string, Summary>;
}

/** A flat list of videos: search results, or any ungrouped list. */
export function FeedCardGrid({ videos, onAction, summaries }: FeedListProps) {
  return (
    <div className={LIST}>
      {videos.map((video) => (
        <FeedVideoCard key={video.id} video={video} onAction={onAction} givenSummary={summaries?.[video.video_id]} />
      ))}
    </div>
  );
}

/** The initial-load placeholder: one day of three videos, like the real thing. */
export function FeedSkeletonGrid({ dayHeader = true }: { dayHeader?: boolean }) {
  return (
    <div aria-hidden="true">
      {dayHeader && <DayHeaderSkeleton />}
      <div className={LIST}>
        <FeedCardSkeleton />
        <FeedCardSkeleton />
        <FeedCardSkeleton />
      </div>
    </div>
  );
}

/** Videos split into calendar days. */
export function FeedDayGroups({ videos, onAction, summaries }: FeedListProps) {
  return (
    <div className={DAYS}>
      {groupByDay(videos).map((day) => (
        <section key={day.key}>
          <DayHeader day={day} />
          <FeedCardGrid videos={day.videos} onAction={onAction} summaries={summaries} />
        </section>
      ))}
    </div>
  );
}
