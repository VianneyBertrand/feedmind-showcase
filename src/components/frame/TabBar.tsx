'use client';

import Link from 'next/link';
import { Heart, Newspaper, Search, Settings, Users, type LucideIcon } from 'lucide-react';
import { FeedLink } from '@/components/frame/FeedLink';
import type { FeedView } from '@/hooks/useFeedView';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';

function tabClass(active: boolean) {
  return cn(
    'flex h-14 flex-1 flex-col items-center justify-center gap-xxs text-caption transition-colors duration-fast focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
    active ? 'text-foreground' : 'text-muted-foreground',
  );
}

function TabContent({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <>
      <Icon className="size-5.5" aria-hidden="true" />
      {label}
    </>
  );
}

/** The sidebar's destinations, under the thumb. Below 1024px. */
export function TabBar({ view, page }: { view: FeedView | null; page: 'creators' | 'settings' | null }) {
  const { t } = useTranslation();
  const feed = [
    ['all', Newspaper, t('nav.feed')],
    ['favorites', Heart, t('nav.favorites')],
    ['search', Search, t('nav.search')],
  ] as const;
  const pages = [
    ['creators', '/creators', Users, t('nav.creators')],
    ['settings', '/profile', Settings, t('nav.settings')],
  ] as const;

  return (
    <nav
      aria-label={t('nav.main')}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto flex max-w-[32rem]">
        {feed.map(([kind, icon, label]) => (
          <FeedLink
            key={kind}
            view={{ kind }}
            aria-current={view?.kind === kind ? 'page' : undefined}
            className={tabClass(view?.kind === kind)}
          >
            <TabContent icon={icon} label={label} />
          </FeedLink>
        ))}
        {pages.map(([id, href, icon, label]) => (
          <Link key={id} href={href} aria-current={page === id ? 'page' : undefined} className={tabClass(page === id)}>
            <TabContent icon={icon} label={label} />
          </Link>
        ))}
      </div>
    </nav>
  );
}
