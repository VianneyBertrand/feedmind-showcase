'use client';

import { Loader2 } from 'lucide-react';
import { CreatorHeader } from '@/components/feed/CreatorHeader';
import FeedCreatorChips from '@/components/feed/FeedCreatorChips';
import { FeedDayGroups, FeedSkeletonGrid } from '@/components/feed/FeedGrid';
import { PageHeader } from '@/components/frame/PageHeader';
import type { FeedAction, FeedVideo } from '@/hooks/useFeed';
import type { FollowedCreator } from '@/hooks/useCreators';
import type { FeedView as View } from '@/hooks/useFeedView';
import { useTranslation } from '@/lib/i18n';

interface FeedViewProps {
  view: View;
  videos: FeedVideo[];
  creators: FollowedCreator[];
  /** A next page is on its way. */
  loadingMore: boolean;
  onAction: (videoId: string, action: FeedAction) => Promise<boolean>;
  /** Watched to ask for the next page before the end is reached. */
  endRef?: React.Ref<HTMLDivElement>;
}

/** The signed-in feed with something to show, or on its way. */
export function FeedView({ view, videos, creators, loadingMore, onAction, endRef }: FeedViewProps) {
  const { t } = useTranslation();
  const favoritesOnly = view.kind === 'favorites';
  const creatorFilter = view.kind === 'creator' ? view.channelId : null;
  const creator = creators.find((c) => c.channel_id === creatorFilter);

  return (
    <>
      {favoritesOnly ? (
        <PageHeader title={t('nav.favorites')} />
      ) : creator ? (
        <CreatorHeader creator={creator} />
      ) : (
        <h1 className="sr-only">{t('nav.feed')}</h1>
      )}

      {!favoritesOnly && creators.length > 0 && (
        <FeedCreatorChips creators={creators} activeCreatorId={creatorFilter} />
      )}

      {videos.length === 0 ? (
        <>
          <FeedSkeletonGrid />
        </>
      ) : (
        <FeedDayGroups videos={videos} onAction={onAction} />
      )}

      {/* Always there, its words change: a region added with its text is often not read. */}
      <p role="status" className="sr-only">
        {videos.length === 0 ? t('feed.loading') : loadingMore ? t('feed.loadingMore') : ''}
      </p>
      <div ref={endRef} className="flex h-10 items-center justify-center">
        {loadingMore && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden="true" />}
      </div>
    </>
  );
}
