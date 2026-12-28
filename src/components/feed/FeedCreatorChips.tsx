'use client';

import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { FeedLink } from '@/components/frame/FeedLink';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { FeedView } from '@/hooks/useFeedView';
import type { FollowedCreator } from '@/hooks/useCreators';

interface FeedCreatorChipsProps {
  creators: Pick<FollowedCreator, 'channel_id' | 'channel_name' | 'channel_thumbnail'>[];
  activeCreatorId: string | null;
  base?: string;
}

function Chip({ active, view, base, className, children }: {
  active: boolean;
  view: FeedView;
  base?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <FeedLink
      base={base}
      view={view}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-11 shrink-0 items-center gap-xs rounded-full border pr-md text-title-sm transition-colors duration-fast focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        active ? 'border-transparent bg-foreground text-background' : 'border-border text-foreground',
        className,
      )}
    >
      {children}
    </FeedLink>
  );
}

/**
 * The sidebar's creators, for the screens without a sidebar: one chip each,
 * with the name, scrolling to the edge of the screen.
 */
export default function FeedCreatorChips({ creators, activeCreatorId, base }: FeedCreatorChipsProps) {
  const { t } = useTranslation();

  return (
    <div className="scrollbar-hide -mx-md mb-xl flex gap-xs overflow-x-auto px-md md:-mx-xl md:px-xl lg:hidden">
      <Chip base={base} active={activeCreatorId === null} view={{ kind: 'all' }} className="pl-md">
        {t('feed.all')}
      </Chip>
      {creators.map((c) => {
        const active = activeCreatorId === c.channel_id;
        const src = c.channel_thumbnail;
        return (
          <Chip
            key={c.channel_id}
            base={base}
            active={active}
            view={active ? { kind: 'all' } : { kind: 'creator', channelId: c.channel_id }}
            className="pl-1.5"
          >
            <ChannelAvatar src={src?.startsWith('//') ? `https:${src}` : src} name={c.channel_name} />
            {c.channel_name}
          </Chip>
        );
      })}
    </div>
  );
}
