'use client';

import { Check, Loader2 } from 'lucide-react';
import { CreatorRowList, CREATOR_ROW } from '@/components/creators/CreatorRowList';
import { Button } from '@/components/ui/button';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { https, formatCount } from '@/lib/creators/format';
import { useTranslation } from '@/lib/i18n';
import type { YouTubeChannelResult } from '@/types/youtube';

interface ChannelResultsProps {
  channels: YouTubeChannelResult[];
  followingId: string | null;
  isFollowing: (channelId: string) => boolean;
  onFollow: (channel: YouTubeChannelResult) => void;
}

/** The channels a search found, each to follow in one tap. */
export function ChannelResults({ channels, followingId, isFollowing, onFollow }: ChannelResultsProps) {
  const { t, locale } = useTranslation();

  return (
    <CreatorRowList>
      {channels.map((channel) => {
        const count = formatCount(channel.subscriberCount ?? null, locale);
        return (
          <li key={channel.channelId} className={CREATOR_ROW}>
            <ChannelAvatar src={https(channel.thumbnailUrl)} name={channel.channelTitle} className="size-11" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-title-md text-foreground">{channel.channelTitle}</p>
              {count && (
                <p className="text-body text-muted-foreground">
                  {count} {t('feed.subscribers')}
                </p>
              )}
            </div>
            {isFollowing(channel.channelId) ? (
              <span className="flex shrink-0 items-center gap-xs text-title-sm text-muted-foreground">
                <Check className="size-4 text-success" aria-hidden="true" />
                {t('feed.following')}
              </span>
            ) : (
              <Button
                onClick={() => onFollow(channel)}
                disabled={followingId !== null}
                aria-label={`${t('feed.follow')} ${channel.channelTitle}`}
              >
                {followingId === channel.channelId && <Loader2 className="animate-spin" />}
                {t('feed.follow')}
              </Button>
            )}
          </li>
        );
      })}
    </CreatorRowList>
  );
}
