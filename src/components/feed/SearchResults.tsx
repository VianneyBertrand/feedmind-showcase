'use client';

import FeedSearchField from '@/components/feed/FeedSearchField';
import { FeedCardGrid, FeedSkeletonGrid } from '@/components/feed/FeedGrid';
import { Notice } from '@/components/frame/Notice';
import { EmptyState } from '@/components/frame/EmptyState';
import { PageHeader } from '@/components/frame/PageHeader';
import type { FeedAction } from '@/hooks/useFeed';
import type { useSemanticSearch } from '@/hooks/useSemanticSearch';
import { useTranslation } from '@/lib/i18n';

type Search = ReturnType<typeof useSemanticSearch>;

type SearchResultsProps = Pick<
  Search,
  'query' | 'setQuery' | 'clear' | 'active' | 'searching' | 'results' | 'degraded' | 'truncated' | 'failed'
> & { onAction: (videoId: string, action: FeedAction) => Promise<boolean> };

/** The search screen, drawn from what it is given. */
export function SearchResults({
  query, setQuery, clear, active, searching, results, degraded, truncated, failed, onAction,
}: SearchResultsProps) {
  const { t } = useTranslation();

  const count = truncated
    ? t('feed.searchResultsCapped', { count: results.length })
    : `${results.length} ${
        results.length === 1 ? t('feed.searchResultsCount') : t('feed.searchResultsCountPlural')
      }`;
  // A search that did not run has found nothing out: it must not read as "no match".
  const broken = active && failed && !searching;
  const nothing = active && results.length === 0 && !searching && !failed;

  return (
    <>
      <PageHeader title={t('nav.search')} description={t('feed.searchIntro')} />
      <FeedSearchField query={query} onQueryChange={setQuery} onClear={clear} searching={searching} />
      {/* Said aloud as the list changes under the field. */}
      <p role="status" className="sr-only">
        {!active ? '' : searching ? t('feed.searching') : nothing ? t('feed.searchNoResults') : count}
      </p>

      {broken && (
        <div className="mt-lg">
          <Notice tone="error">{t('feed.searchFailed')}</Notice>
        </div>
      )}

      {active && degraded && (
        <div className="mt-lg">
          <Notice tone="warning">{t('feed.searchDegraded')}</Notice>
        </div>
      )}

      {active && results.length > 0 && (
        <div className="mt-lg">
          <h2 className="text-body-lg text-muted-foreground">{count}</h2>
          {/* By relevance, so without days: the order is not chronological. */}
          <FeedCardGrid videos={results} onAction={onAction} />
        </div>
      )}

      {active && results.length === 0 && searching && <FeedSkeletonGrid dayHeader={false} />}

      {nothing && <EmptyState title={t('feed.searchNoResults')} description={t('feed.searchNoResultsHint')} />}
    </>
  );
}
