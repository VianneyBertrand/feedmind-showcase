'use client';

import { useTranslation } from '@/lib/i18n';
import { useFeedView } from '@/hooks/useFeedView';
import { useDemoFeed } from '@/hooks/useDemoFeed';
import { getDemoContentCreators } from '@/lib/demo/content';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { PageHeader } from '@/components/frame/PageHeader';
import FeedCreatorChips from '@/components/feed/FeedCreatorChips';
import { FeedDayGroups, FeedSkeletonGrid } from '@/components/feed/FeedGrid';

/** The feed without an account: same frame, same rows, chosen and frozen content. */
export default function DemoFeedClient() {
  const { t, locale } = useTranslation();
  const { feed, performAction } = useDemoFeed();
  const view = useFeedView();
  const creators = getDemoContentCreators(locale);
  const creator = view.kind === 'creator' ? creators.find((c) => c.channel_id === view.channelId) : undefined;

  return (
    <>
      {creator ? (
        <PageHeader
          title={creator.channel_name}
          media={
            <ChannelAvatar src={creator.channel_thumbnail} name={creator.channel_name} className="size-14 lg:size-section" />
          }
        />
      ) : (
        <h1 className="sr-only">{t('nav.feed')}</h1>
      )}

      {/* On a computer the same words sit at the foot of the sidebar. */}
      {!creator && <p className="mb-lg text-body-lg text-muted-foreground lg:hidden">{t('demo.banner')}</p>}

      <FeedCreatorChips base="/demo" creators={creators} activeCreatorId={creator?.channel_id ?? null} />

      {feed ? (
        <FeedDayGroups
          videos={creator ? feed.videos.filter((v) => v.channel_id === creator.channel_id) : feed.videos}
          summaries={feed.summaries}
          onAction={performAction}
        />
      ) : (
        <FeedSkeletonGrid />
      )}
    </>
  );
}
