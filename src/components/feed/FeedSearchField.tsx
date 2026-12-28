'use client';

import { Search, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/lib/i18n';

interface FeedSearchFieldProps {
  query: string;
  onQueryChange: (value: string) => void;
  onClear: () => void;
  searching: boolean;
}

export default function FeedSearchField({ query, onQueryChange, onClear, searching }: FeedSearchFieldProps) {
  const { t } = useTranslation();

  return (
    <div className="relative">
      <Search className="absolute top-1/2 left-md size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input
        // The page exists for this field: opening it is asking for the focus.
        // eslint-disable-next-line jsx-a11y/no-autofocus
        autoFocus
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClear();
        }}
        aria-label={t('feed.searchFeed')}
        placeholder={t('feed.searchFeedPlaceholder')}
        className="px-xxl"
      />
      {searching ? (
        <Loader2 className="absolute top-1/2 right-md size-5 -mt-2.5 animate-spin text-muted-foreground" />
      ) : (
        query && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClear}
            aria-label={t('feed.searchClear')}
            className="absolute top-1/2 right-xxs -translate-y-1/2"
          >
            <X />
          </Button>
        )
      )}
    </div>
  );
}
