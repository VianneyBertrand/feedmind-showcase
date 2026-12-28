'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect, useSyncExternalStore } from 'react';
import { translations, type Locale } from '@/lib/i18n/translations';
import { detectBrowserLanguage } from '@/lib/i18n/detect';

/** The stored preference never changes while an error page is on screen. */
const subscribe = () => () => {};

function readLocale(): Locale {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem('locale');
  } catch {
    /* storage unavailable (private mode, blocked cookies) — fall through */
  }
  return stored === 'fr' || stored === 'en' ? stored : detectBrowserLanguage();
}

/**
 * `global-error` replaces the root layout, so it mounts *outside* the
 * I18nProvider — `useTranslation()` would throw here. It reads the dictionary
 * directly instead, and resolves the locale the way the provider does (stored
 * preference first, browser second).
 *
 * localStorage is an external store, not React state: reading it in a lazy
 * initializer throws during the server pass, and reading it in an effect makes
 * the page render once in the wrong language. `useSyncExternalStore` is the
 * one shape that renders 'en' on the server and the real value on the client
 * without a hydration mismatch.
 */
function useStandaloneLocale(): Locale {
  return useSyncExternalStore<Locale>(subscribe, readLocale, () => 'en');
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const locale = useStandaloneLocale();
  const t = translations[locale].errorPage;

  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang={locale}>
      <body
        style={{
          margin: 0,
          fontFamily: 'system-ui, sans-serif',
          background: '#fafafa',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh',
        }}
      >
        <div style={{ textAlign: 'center', padding: '2rem' }}>
          <h2
            style={{ fontSize: '1.25rem', fontWeight: 600, color: '#111', marginBottom: '0.5rem' }}
          >
            {t.title}
          </h2>
          <p style={{ fontSize: '0.875rem', color: '#666', marginBottom: '1.5rem' }}>
            {t.criticalDescription}
          </p>
          <button
            onClick={reset}
            style={{
              padding: '0.5rem 1.5rem',
              fontSize: '0.875rem',
              fontWeight: 500,
              background: '#111',
              color: '#fff',
              border: 'none',
              borderRadius: '0.5rem',
              cursor: 'pointer',
            }}
          >
            {t.retry}
          </button>
        </div>
      </body>
    </html>
  );
}
