/** Relative date, via the platform: `numeric: 'auto'` gives "hier", "yesterday". */
export function formatRelativeDays(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  const ms = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;

  const days = Math.floor(ms / (1000 * 60 * 60 * 24));
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });

  if (days < 7) return rtf.format(-days, 'day');
  if (days < 30) return rtf.format(-Math.floor(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.floor(days / 30), 'month');
  return rtf.format(-Math.floor(days / 365), 'year');
}

/** "1.2M" / "1,2 M": the platform's own short form in each language. */
export function formatCount(count: number | string | null, locale: string): string | null {
  const n = Number(count);
  if (!count || Number.isNaN(n)) return null;
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** YouTube gives some pictures without a scheme. */
export const https = (url: string | null | undefined) => (url?.startsWith('//') ? `https:${url}` : url || null);
