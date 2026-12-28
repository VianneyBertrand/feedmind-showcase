'use client';

import Link from 'next/link';
import { CreatorRowList, CREATOR_ROW } from '@/components/creators/CreatorRowList';
import { FeedLink } from '@/components/frame/FeedLink';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { Button } from '@/components/ui/button';
import type { FollowedCreator } from '@/hooks/useCreators';
import { formatRelativeDays, https } from '@/lib/creators/format';
import { useTranslation } from '@/lib/i18n';

interface FollowedListProps {
  creators: FollowedCreator[];
  /** By channel id. */
  stats: Record<string, { lastVideoAt?: string | null } | undefined>;
  /** How many creators the plan covers, for those past it. */
  limit: number;
  onUnfollow: (creator: FollowedCreator) => void;
}

/** The creators already followed, the paused ones explained first. */
export function FollowedList({ creators, stats, limit, onUnfollow }: FollowedListProps) {
  const { t, locale } = useTranslation();

  return (
    <>
      {creators.some((c) => c.paused) && (
        <section className="mb-xl space-y-md">
          <div className="space-y-xs">
            <h2 className="text-title-xl text-foreground">{t('creators.pausedTitle', { count: limit })}</h2>
            <p className="max-w-[60ch] text-body-lg text-soft-foreground">{t('creators.pausedBody')}</p>
          </div>
          <Button asChild>
            <Link href="/pricing">{t('profile.seePlans')}</Link>
          </Button>
        </section>
      )}

      <CreatorRowList label={t('feed.yourCreators')}>
        {creators.map((c) => {
          const when = formatRelativeDays(stats[c.channel_id]?.lastVideoAt ?? null, locale);
          const line = c.paused ? t('creators.paused') : when && t('creators.lastVideo', { when });
          return (
            <li key={c.id} className={CREATOR_ROW}>
              <FeedLink
                view={{ kind: 'creator', channelId: c.channel_id }}
                className="group flex min-w-0 flex-1 items-center gap-md rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <ChannelAvatar src={https(c.channel_thumbnail)} name={c.channel_name} className="size-11" />
                <span className="min-w-0">
                  <span className="block truncate text-title-md text-foreground underline-offset-4 group-hover:underline group-hover:decoration-1">
                    {c.channel_name}
                  </span>
                  {line && <span className="block text-body text-muted-foreground">{line}</span>}
                </span>
              </FeedLink>
              <Button
                variant="outline"
                onClick={() => onUnfollow(c)}
                aria-label={`${t('creators.unfollow')} ${c.channel_name}`}
              >
                {t('creators.unfollow')}
              </Button>
            </li>
          );
        })}
      </CreatorRowList>
    </>
  );
}
