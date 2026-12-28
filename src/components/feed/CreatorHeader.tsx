import { PageHeader } from '@/components/frame/PageHeader';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import type { FollowedCreator } from '@/hooks/useCreators';

/** The title of one creator's videos, with or without any to show. */
export function CreatorHeader({ creator }: { creator: Pick<FollowedCreator, 'channel_name' | 'channel_thumbnail'> }) {
  return (
    <PageHeader
      title={creator.channel_name}
      media={
        <ChannelAvatar src={creator.channel_thumbnail} name={creator.channel_name} className="size-14 lg:size-section" />
      }
    />
  );
}
