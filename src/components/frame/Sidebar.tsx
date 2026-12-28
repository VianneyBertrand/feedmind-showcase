'use client';

import Link from 'next/link';
import { Heart, Newspaper, Plus, Search, type LucideIcon } from 'lucide-react';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { Button } from '@/components/ui/button';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { FeedLink } from '@/components/frame/FeedLink';
import { UserAvatar } from '@/components/frame/UserAvatar';
import { Wordmark } from '@/components/frame/Wordmark';
import { useAuth } from '@/lib/auth/context';
import { useCreators } from '@/hooks/useCreators';
import type { FeedView } from '@/hooks/useFeedView';
import { TIER_NAME_KEYS } from '@/hooks/useSettings';
import { getDemoContentCreators } from '@/lib/demo/content';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

/** Every row of the sidebar: same height, same edges, same three states. */
function rowClass(active: boolean) {
  return cn(
    'flex h-10 w-full items-center gap-sm rounded-lg px-sm text-body-lg transition-colors duration-fast focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
    active ? 'bg-muted text-foreground' : 'text-soft-foreground hover:bg-card hover:text-foreground',
  );
}

function NavRow({ icon: Icon, label, count, view, active }: {
  icon: LucideIcon;
  label: string;
  count?: number;
  view: FeedView;
  active: boolean;
}) {
  return (
    <FeedLink view={view} aria-current={active ? 'page' : undefined} className={rowClass(active)}>
      <span className="flex size-6 shrink-0 items-center justify-center">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="flex-1">{label}</span>
      {!!count && <span className="text-body text-muted-foreground tabular-nums">{count}</span>}
    </FeedLink>
  );
}

function CreatorRow({ channelId, name, thumbnail, view, base }: {
  channelId: string;
  name: string;
  thumbnail: string | null;
  /** The view on screen, or null on a page that is not the feed. */
  view: FeedView | null;
  base?: string;
}) {
  const active = view?.kind === 'creator' && view.channelId === channelId;
  return (
    <li>
      <FeedLink
        base={base}
        // A second click on the open creator goes back to everyone.
        view={active ? { kind: 'all' } : { kind: 'creator', channelId }}
        aria-current={active ? 'page' : undefined}
        className={rowClass(active)}
      >
        <ChannelAvatar src={thumbnail} name={name} className="size-6" />
        <span className="truncate">{name}</span>
      </FeedLink>
    </li>
  );
}

const SHELL =
  'sticky top-0 hidden h-dvh flex-col border-r border-border bg-background px-sm pt-md pb-sm lg:flex';
const SECTION_TITLE = 'text-title-sm text-muted-foreground';

export function Sidebar({ view, onSettings }: { view: FeedView | null; onSettings: boolean }) {
  const { t } = useTranslation();
  const { user, tier } = useAuth();
  const { creators } = useCreators();
  const favorites = useQuery(api.feedStatus.countFavorites) ?? 0;

  return (
    <aside className={SHELL}>
      <Wordmark className="self-start px-sm" />

      <nav aria-label={t('nav.main')} className="mt-md flex min-h-0 flex-1 flex-col">
        <div className="space-y-xxs">
          <NavRow icon={Newspaper} label={t('nav.feed')} view={{ kind: 'all' }} active={view?.kind === 'all'} />
          <NavRow
            icon={Heart}
            label={t('nav.favorites')}
            count={favorites}
            view={{ kind: 'favorites' }}
            active={view?.kind === 'favorites'}
          />
          <NavRow icon={Search} label={t('nav.search')} view={{ kind: 'search' }} active={view?.kind === 'search'} />
        </div>

        <div className="mt-xl flex h-10 shrink-0 items-center justify-between pl-sm">
          <Link
            href="/creators"
            className={cn(SECTION_TITLE, 'rounded-sm transition-colors duration-fast hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring')}
          >
            {t('nav.creators')}
          </Link>
          <Button asChild variant="ghost" size="icon">
            <Link href="/creators" aria-label={t('feed.addCreator')}>
              <Plus />
            </Link>
          </Button>
        </div>
        <ul className="scrollbar-light min-h-0 flex-1 space-y-xxs overflow-y-auto pb-md">
          {creators.map((c) => (
            <CreatorRow
              key={c.id}
              channelId={c.channel_id}
              name={c.channel_name}
              thumbnail={c.channel_thumbnail?.startsWith('//') ? `https:${c.channel_thumbnail}` : c.channel_thumbnail}
              view={view}
            />
          ))}
        </ul>
      </nav>

      <div className="border-t border-border pt-sm">
        <Link
          href="/profile"
          aria-current={onSettings ? 'page' : undefined}
          aria-label={`${t('nav.settings')}, ${user?.email ?? ''}`}
          className={cn(rowClass(onSettings), 'h-14')}
        >
          <UserAvatar user={user} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-title-sm text-foreground">{user?.name || user?.email}</span>
            <span className="block text-body-sm text-muted-foreground">{user && t(TIER_NAME_KEYS[tier])}</span>
          </span>
        </Link>
      </div>
    </aside>
  );
}

/** The same sidebar for a visitor: the demo's creators, and the way in. */
export function DemoSidebar({ view }: { view: FeedView }) {
  const { t, locale } = useTranslation();

  return (
    <aside className={SHELL}>
      <Wordmark className="self-start px-sm" />

      <nav aria-label={t('nav.main')} className="mt-md flex min-h-0 flex-1 flex-col">
        <FeedLink
          base="/demo"
          view={{ kind: 'all' }}
          aria-current={view.kind === 'all' ? 'page' : undefined}
          className={rowClass(view.kind === 'all')}
        >
          <span className="flex size-6 shrink-0 items-center justify-center">
            <Newspaper className="size-5" aria-hidden="true" />
          </span>
          {t('nav.feed')}
        </FeedLink>
        <h2 className={cn(SECTION_TITLE, 'mt-xl flex h-10 shrink-0 items-center pl-sm')}>{t('nav.creators')}</h2>
        <ul className="scrollbar-light min-h-0 flex-1 space-y-xxs overflow-y-auto pb-md">
          {getDemoContentCreators(locale).map((c) => (
            <CreatorRow
              key={c.channel_id}
              channelId={c.channel_id}
              name={c.channel_name}
              thumbnail={c.channel_thumbnail}
              view={view}
              base="/demo"
            />
          ))}
        </ul>
      </nav>

      <div className="border-t border-border px-sm pt-md pb-xs">
        <p className="text-body text-muted-foreground">{t('demo.banner')}</p>
        <Button asChild className="mt-md w-full">
          <Link href="/signup">{t('demo.cta')}</Link>
        </Button>
        <Button asChild variant="ghost" className="mt-xxs w-full">
          <Link href="/login">{t('guest.signIn')}</Link>
        </Button>
      </div>
    </aside>
  );
}
