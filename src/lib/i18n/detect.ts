import type { Locale } from './translations';

/**
 * Detect the user's preferred language from browser settings.
 * Returns 'fr' if the browser language starts with 'fr', otherwise 'en'.
 */
export function detectBrowserLanguage(): Locale {
  if (typeof navigator === 'undefined') {
    return 'en';
  }

  const languages = navigator.languages ?? [navigator.language];

  for (const lang of languages) {
    if (lang.toLowerCase().startsWith('fr')) {
      return 'fr';
    }
  }

  return 'en';
}

/**
 * Server-side counterpart of `detectBrowserLanguage`, reading the request's
 * Accept-Language header so the first HTML payload is already in the visitor's
 * language. Mirrors the client heuristic exactly (any `fr*` tag wins) — a
 * divergence would show up as a flash of English on hydration.
 */
export function detectHeaderLanguage(acceptLanguage: string | null | undefined): Locale {
  if (!acceptLanguage) {
    return 'en';
  }

  for (const part of acceptLanguage.split(',')) {
    // "fr-FR,fr;q=0.9,en;q=0.8" → compare the tag, drop the q-factor.
    if (part.split(';')[0].trim().toLowerCase().startsWith('fr')) {
      return 'fr';
    }
  }

  return 'en';
}
