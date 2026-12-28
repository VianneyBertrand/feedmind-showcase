'use client';

import { useEffect, useRef } from 'react';
import { Loader2, Plus, Search, X } from 'lucide-react';
import { EmptyState } from '@/components/frame/EmptyState';
import { StepHeader } from '@/components/onboarding/StepHeader';
import { ChannelAvatar } from '@/components/summary/ChannelAvatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Onboarding } from '@/hooks/useOnboarding';
import { useTranslation } from '@/lib/i18n';

const SHOWN = 5;

type Props = Pick<
  Onboarding,
  | 'selectedCreators' | 'searchQuery' | 'searchResults' | 'isSearching' | 'noResults' | 'alreadyChosen' | 'full' | 'skipping'
  | 'handleSearch' | 'addCreator' | 'removeCreator' | 'setStep' | 'skip'
> & { takeFocus: boolean };

export function CreatorsStep({
  selectedCreators, searchQuery, searchResults, isSearching, noResults, alreadyChosen, full, skipping,
  handleSearch, addCreator, removeCreator, setStep, skip, takeFocus,
}: Props) {
  const { t } = useTranslation();
  const search = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  const chosen = useRef<HTMLDivElement>(null);
  const count = useRef(selectedCreators.length);
  const results = full ? [] : searchResults.slice(0, SHOWN);

  // Adding or removing takes away the button that was pressed: put the focus
  // where the next move is, or a keyboard starts again from the top.
  useEffect(() => {
    const before = count.current;
    count.current = selectedCreators.length;
    if (before === selectedCreators.length) return;
    // After a removal, not the search field: a phone would open its keyboard over the list.
    const target = selectedCreators.length < before ? chosen : full ? next : search;
    target.current?.focus();
  }, [selectedCreators.length, full]);

  // What a screen reader hears while the eyes would see the list change.
  const status = isSearching
    ? t('onboarding.searching')
    : noResults
      ? t('feed.noChannelsFound')
      : alreadyChosen
        ? t('onboarding.alreadyChosen')
      : results.length > 0
        ? t('onboarding.resultsCount', { count: results.length })
        : '';

  return (
    <>
      <StepHeader
        step={1}
        title={t('onboarding.creatorsTitle')}
        description={t('onboarding.creatorsSubtitle')}
        takeFocus={takeFocus}
      />

      <div className="relative">
        <Search className="absolute top-1/2 left-md size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          ref={search}
          value={searchQuery}
          onChange={(e) => handleSearch(e.target.value)}
          aria-label={t('feed.addCreator')}
          placeholder={t('onboarding.searchPlaceholder')}
          className="px-xxl"
          disabled={full || skipping}
        />
        {isSearching && (
          <Loader2
            className="absolute top-1/2 right-md -mt-2.5 size-5 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        )}
      </div>
      <p role="status" className="sr-only">{status}</p>

      {results.length > 0 && (
        <ul className="mt-xs">
          {results.map((channel) => (
            <li key={channel.channelId}>
              <button
                type="button"
                onClick={() => addCreator(channel)}
                disabled={skipping}
                className="flex min-h-15 w-full cursor-pointer items-center gap-sm rounded-lg px-md text-left transition-colors duration-fast hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <ChannelAvatar src={channel.thumbnail ?? null} name={channel.name} className="size-9" />
                <span className="flex-1 truncate text-title-md text-foreground">{channel.name}</span>
                <Plus className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {noResults && <EmptyState title={t('feed.noChannelsFound')} description={t('feed.noChannelsFoundHint')} />}

      {alreadyChosen && <p className="mt-md text-body-lg text-muted-foreground">{t('onboarding.alreadyChosen')}</p>}

      <div ref={chosen} tabIndex={-1} className="outline-none">
        {selectedCreators.length > 0 && (
          <div className="mt-lg">
            <h2 className="text-title-sm text-muted-foreground">
              {t('onboarding.selectedCount', { count: selectedCreators.length })}
            </h2>
            <ul className="mt-xs divide-y divide-border border-y border-border">
              {selectedCreators.map((creator) => (
                <li key={creator.channelId} className="flex min-h-15 items-center gap-sm pl-md">
                  <ChannelAvatar src={creator.thumbnail ?? null} name={creator.name} className="size-9" />
                  <span className="flex-1 truncate text-title-md text-foreground">{creator.name}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => removeCreator(creator.channelId)}
                    aria-label={`${t('feed.remove')} ${creator.name}`}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="mt-xl space-y-xs">
        <Button
          ref={next}
          size="lg"
          className="w-full"
          onClick={() => setStep('digest')}
          disabled={selectedCreators.length === 0 || skipping}
        >
          {t('onboarding.continue')}
        </Button>
        <Button variant="ghost" className="w-full" onClick={skip} disabled={skipping}>
          {skipping && <Loader2 className="animate-spin" />}
          {t('onboarding.skip')}
        </Button>
      </div>
    </>
  );
}
