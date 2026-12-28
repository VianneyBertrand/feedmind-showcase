'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { FeedSkeletonGrid } from '@/components/feed/FeedGrid';
import { ROW_GRID, ROW_THUMBNAIL } from '@/lib/feed/layout';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Placeholder row, laid out by the same grid as the real one. */
export function FeedCardSkeleton() {
  return (
    <div className="@container">
      <div className={ROW_GRID}>
        <Skeleton className="col-span-full h-5 w-40 @[600px]:col-span-1" />
        <div className="space-y-xs">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-2/3" />
        </div>
        <Skeleton className={cn(ROW_THUMBNAIL, 'aspect-video w-full rounded-lg')} />
        <div className="col-span-full space-y-xs @[600px]:col-span-1">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-1/2" />
        </div>
        <Skeleton className="col-span-full h-4 w-full @[600px]:col-span-1" />
      </div>
    </div>
  );
}

export function DayHeaderSkeleton() {
  return (
    <div>
      <div className="flex items-end justify-between">
        <Skeleton className="h-9 w-48 lg:h-10" />
        <Skeleton className="h-5 w-40" />
      </div>
      <Skeleton className="mt-md h-1.5 w-full rounded-full" />
    </div>
  );
}

/** Whole-page placeholder, shown while the session, the profile and the feed chunk load. */
export function FeedPageSkeleton() {
  const { t } = useTranslation();
  return (
    <>
      {/* The placeholder is hidden from a screen reader: this is what it gets instead. */}
      <div role="status">
        <h1 className="sr-only">{t('feed.loading')}</h1>
      </div>
      <FeedSkeletonGrid />
    </>
  );
}
