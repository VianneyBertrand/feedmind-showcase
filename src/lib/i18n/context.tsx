'use client';

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from 'react';
import { translations, type Locale, type TranslationKey } from './translations';
import { detectBrowserLanguage } from './detect';
import { useAuth } from '@/lib/auth/context';

const LOCALE_STORAGE_KEY = 'locale';

/**
 * Resolve a dot-notation key path against a nested object.
 */
function getNestedValue(obj: Record<string, unknown>, path: string): string {
  const keys = path.split('.');
  let current: unknown = obj;

  for (const key of keys) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return path;
    }
    current = (current as Record<string, unknown>)[key];
  }

  if (typeof current === 'string') {
    return current;
  }

  return path;
}

function interpolate(text: string, params?: Record<string, string | number>): string {
  if (!params) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (_, key) => String(params[key] ?? `{{${key}}}`));
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

interface I18nProviderProps {
  children: ReactNode;
  /**
   * Locale resolved from the request's Accept-Language header. Seeding the
   * initial state with it means server and client render the same language on
   * the first pass — no hydration mismatch, and no flash of English before the
   * mount effect reads localStorage.
   */
  serverLocale?: Locale;
}

export function I18nProvider({ children, serverLocale = 'en' }: I18nProviderProps) {
  const [locale, setLocaleState] = useState<Locale>(serverLocale);
  const [mounted, setMounted] = useState(false);
  const { uiLocale, isGuest } = useAuth();

  // On mount: read from localStorage or detect from browser
  useEffect(() => {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'en' || stored === 'fr') {
      // Deliberate: localStorage does not exist during server rendering, so
      // the stored locale can only be applied after hydration. Reading it in
      // the state initialiser would make server and client HTML differ.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(stored);
    } else {
      setLocaleState(detectBrowserLanguage());
    }
    setMounted(true);
  }, []);

  // Sync locale from DB when authenticated user has a non-auto ui_locale
  useEffect(() => {
    if (!mounted || isGuest) return;
    if (uiLocale === 'fr' || uiLocale === 'en') {
      // Deliberate: the saved preference arrives from Convex after mount and
      // overrides the browser's locale; this effect is that synchronisation.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLocaleState(uiLocale);
      localStorage.setItem(LOCALE_STORAGE_KEY, uiLocale);
    }
  }, [uiLocale, isGuest, mounted]);

  // When locale changes: persist and update html lang attribute
  useEffect(() => {
    if (!mounted) return;
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    document.documentElement.lang = locale;
  }, [locale, mounted]);

  const setLocale = useCallback((newLocale: Locale) => {
    setLocaleState(newLocale);
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      return interpolate(
        getNestedValue(
          translations[locale] as unknown as Record<string, unknown>,
          key,
        ),
        params,
      );
    },
    [locale],
  );

  // No pre-mount fallback needed: `locale` starts at `serverLocale`, the same
  // value the server rendered with, so the hydration pass matches by
  // construction. Only a stored override (or a signed-in user's uiLocale)
  // moves it afterwards.
  const value: I18nContextValue = { locale, setLocale, t };

  return <I18nContext value={value}>{children}</I18nContext>;
}

/**
 * Hook to access translations, current locale, and locale setter.
 * Must be used within an I18nProvider.
 */
export function useTranslation() {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error('useTranslation must be used within an I18nProvider');
  }

  return context;
}
