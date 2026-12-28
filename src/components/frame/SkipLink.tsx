'use client';

import { useTranslation } from '@/lib/i18n';

/** The id every `<main>` carries. */
export const MAIN_ID = 'main-content';

/** Unseen until the keyboard reaches it: the first stop of every page, past the menu. */
export function SkipLink() {
  const { t } = useTranslation();

  return (
    <a
      href={`#${MAIN_ID}`}
      className="sr-only focus:not-sr-only focus:fixed focus:top-xs focus:left-xs focus:z-[60] focus:rounded-md focus:bg-popover focus:px-md focus:py-sm focus:text-body focus:text-foreground focus:outline-2 focus:outline-ring"
    >
      {t('nav.skip')}
    </a>
  );
}
