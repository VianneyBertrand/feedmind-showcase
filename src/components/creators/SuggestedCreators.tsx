'use client';

import { useState } from 'react';
import { useQuery } from 'convex/react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../../../convex/_generated/api';
import { TimeBar } from '@/components/feed/TimeBar';
import { Button } from '@/components/ui/button';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { useCreatorLimit } from '@/hooks/useCreatorLimit';
import { useCreators } from '@/hooks/useCreators';
import { useTranslation } from '@/lib/i18n';
import { getDemoCreators, type PopularCreator } from '@/lib/config/popular-creators';

const SHOWN = 3;

/**
 * A few creators to follow in one tap, for a screen that has nothing yet. They
 * are those a new account starts with: their videos are already in the
 * database, so each row shows the latest one summed up, and the feed fills at
 * once. Nothing when the plan has no place left.
 */
export function SuggestedCreators({ title, onFollowed }: { title: string; onFollowed?: () => void }) {
  const { t, locale } = useTranslation();
  const { creators, followCreator, isFollowing } = useCreators();
  const { limitReached } = useCreatorLimit(creators);
  const [followingId, setFollowingId] = useState<string | null>(null);

  const suggestions = getDemoCreators(locale)
    .filter((c) => !isFollowing(c.channel_id))
    .slice(0, SHOWN);
  const hidden = limitReached || suggestions.length === 0;
  // A row goes without its video until this answers.
  const videos = useQuery(api.creators.suggestedVideos, hidden ? 'skip' : { locale });
  if (hidden) return null;

  const follow = async (creator: PopularCreator) => {
    setFollowingId(creator.channel_id);
    const followed = await followCreator(creator.channel_id);
    setFollowingId(null);
    if (!followed) return void toast.error(t('errors.follow'));
    toast.success(t('creators.followSuccess', { name: creator.channel_name }));
    onFollowed?.();
  };

  return (
    <section>
      <h2 className="text-title-xl text-foreground">{title}</h2>
      <ul className="mt-md divide-y divide-border border-y border-border">
        {suggestions.map((c) => {
          const latest = videos?.find((v) => v.channelId === c.channel_id);
          return (
            <li key={c.channel_id} className="flex min-h-20 items-center gap-md py-md">
              <ChannelAvatar src={c.channel_thumbnail} name={c.channel_name} className="size-11 self-start" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-title-md text-foreground">{c.channel_name}</p>
                {latest && (
                  <div className="space-y-xs">
                    <p className="line-clamp-2 text-body-lg text-soft-foreground">{latest.title}</p>
                    <TimeBar readingMinutes={latest.readingMinutes} durationSeconds={latest.durationSeconds} />
                  </div>
                )}
              </div>
              <Button
                variant="outline"
                onClick={() => follow(c)}
                disabled={followingId !== null}
                aria-label={`${t('feed.follow')} ${c.channel_name}`}
              >
                {followingId === c.channel_id && <Loader2 className="animate-spin" />}
                {t('feed.follow')}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
