/**
 * How long a summary takes to read, and how long a video lasts.
 *
 * Pure: imported by Convex queries, by the feed and by the landing fixtures, so
 * the same summary is never announced with two different times.
 */

/** Average silent reading speed for prose, in words per minute. */
export const READING_WPM = 230;

/** Whole minutes, never 0: "0 min to read" is not a duration. */
export function readingMinutes(text: string): number {
  const words = text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return Math.max(1, Math.round(words / READING_WPM));
}

/** Reading time of a cached summary row, or null when there is nothing to read. */
export function summaryReadingMinutes(summaryJson: string): number | null {
  try {
    const { content } = JSON.parse(summaryJson) as { content?: unknown };
    return typeof content === "string" && content.trim() ? readingMinutes(content) : null;
  } catch {
    // Malformed row: `extractTakeaway` reads the same one and logs it.
    return null;
  }
}

/**
 * ISO 8601 duration ("PT1H2M3S") to seconds.
 *
 * Null when it is unknown. YouTube answers "P0D" for a live stream that is
 * still running or not started: that is not a video of zero seconds.
 */
export function parseIsoDuration(iso: string): number | null {
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return null;
  const [d, h, min, s] = m.slice(1).map((x) => Number(x ?? 0));
  return d * 86_400 + h * 3_600 + min * 60 + s || null;
}

/** "45 min"; above the hour "1 h 37" in French, "1h 37m" in English. */
export function formatMinutes(minutes: number, locale: string): string {
  if (minutes < 60) return `${minutes}\u00a0min`;
  const h = Math.floor(minutes / 60);
  const m = String(minutes % 60).padStart(2, "0");
  return locale === "fr" ? `${h}\u00a0h\u00a0${m}` : `${h}h\u00a0${m}m`;
}
