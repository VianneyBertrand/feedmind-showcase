'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ConfirmEmail } from '@/components/auth/ConfirmEmail';
import { SuggestedCreators } from '@/components/creators/SuggestedCreators';
import { CreatorHeader } from '@/components/feed/CreatorHeader';
import FeedCreatorChips from '@/components/feed/FeedCreatorChips';
import { FeedSkeletonGrid } from '@/components/feed/FeedGrid';
import { FeedLink } from '@/components/frame/FeedLink';
import { PageHeader } from '@/components/frame/PageHeader';
import { Button } from '@/components/ui/button';
import { useCreators, type FollowedCreator } from '@/hooks/useCreators';
import type { FeedView } from '@/hooks/useFeedView';
import { useAuth } from '@/lib/auth/context';
import { useTranslation } from '@/lib/i18n';

/** Following a creator asks YouTube for their latest videos: two sources, 10 s each at most. */
const FETCH_MS = 22_000;

/** True while the first videos of a creator followed a moment ago may still come. */
function useJustFollowed(creators: FollowedCreator[]) {
  const latest = Math.max(0, ...creators.map((c) => Date.parse(c.created_at)));
  const [waitedFor, setWaitedFor] = useState(0);

  useEffect(() => {
    // The date is the server's: a device with a slow clock must not wait longer.
    const left = Math.min(FETCH_MS, latest + FETCH_MS - Date.now());
    const timer = setTimeout(() => setWaitedFor(latest), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [latest]);

  return waitedFor !== latest;
}

/**
 * A view of the feed with no video. It says why, because the reasons differ:
 * nobody followed, videos on their way, nothing published, address not checked.
 */
export default function FeedEmptyState({ view }: { view: FeedView }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { creators, loading } = useCreators();
  const creator = view.kind === 'creator' ? creators.find((c) => c.channel_id === view.channelId) : undefined;
  const justFollowed = useJustFollowed(creator ? [creator] : creators);

  if (view.kind === 'favorites') {
    return (
      <>
        <PageHeader title={t('nav.favorites')} description={t('feed.noFavorites')} />
        <BackToFeed />
      </>
    );
  }

  if (loading || (justFollowed && (creator || view.kind === 'all'))) {
    return (
      <>
        {creator ? <CreatorHeader creator={creator} /> : <h1 className="sr-only">{t('nav.feed')}</h1>}
        <p role="status" className="sr-only">
          {t('feed.fetchingVideos')}
        </p>
        <FeedSkeletonGrid />
      </>
    );
  }

  if (view.kind === 'creator' && !creator) {
    return (
      <>
        <PageHeader title={t('nav.feed')} description={t('feed.emptyNotFollowed')} />
        <BackToFeed />
      </>
    );
  }

  const confirm = user?.emailVerified === false && creators.length > 0 && (
    <ConfirmEmail
      email={user.email}
      body={t('feed.confirmBody', { email: user.email })}
      button={t('feed.confirmButton')}
      sent={t('feed.confirmSent')}
    />
  );

  if (creator) {
    return (
      <>
        <CreatorHeader creator={creator} />
        <FeedCreatorChips creators={creators} activeCreatorId={creator.channel_id} />
        <p className="mb-xl max-w-[60ch] text-body-lg text-muted-foreground">
          {t('feed.emptyOne', { name: creator.channel_name })}
        </p>
        {confirm || (
          <Button asChild variant="outline">
            <a href={`https://www.youtube.com/channel/${creator.channel_id}`} target="_blank" rel="noopener noreferrer">
              {t('feed.openChannel')}
            </a>
          </Button>
        )}
      </>
    );
  }

  const why =
    creators.length === 0
      ? t('feed.emptyNobody')
      : creators.length === 1
        ? t('feed.emptyOne', { name: creators[0].channel_name })
        : t('feed.emptyMany');

  return (
    <>
      <PageHeader title={t('nav.feed')} description={why} />
      <div className="space-y-section">
        {confirm || (
          <Button asChild>
            <Link href="/creators">{t('feed.addCreator')}</Link>
          </Button>
        )}
        <SuggestedCreators title={t(creators.length === 0 ? 'creators.suggestions' : 'creators.meanwhile')} />
      </div>
    </>
  );
}

function BackToFeed() {
  const { t } = useTranslation();
  return (
    <Button asChild>
      <FeedLink view={{ kind: 'all' }}>{t('feed.backToFeed')}</FeedLink>
    </Button>
  );
}
