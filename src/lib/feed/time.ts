import type { FeedVideo } from '@/hooks/useFeed';
import { formatMinutes } from '../../../convex/lib/readingTime';

export { formatMinutes };

/** Whole minutes as shown under a thumbnail; the day total adds up these. */
function shownMinutes(seconds: number): number {
  return Math.max(1, Math.round(seconds / 60));
}

export function formatVideoLength(seconds: number, locale: string): string {
  return seconds < 60 ? `${seconds}\u00a0s` : formatMinutes(shownMinutes(seconds), locale);
}

/** "16 h 36" in French, "4:36 PM" in English. */
export function formatClock(iso: string, locale: string): string {
  const time = new Date(iso).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return locale === 'fr' ? time.replace(':', '\u00a0h\u00a0') : time;
}

export interface FeedDay {
  /** Local calendar day, "2026-12-22"; "undated" when YouTube gave no date. */
  key: string;
  date: Date | null;
  videos: FeedVideo[];
}

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Days between two calendar dates, whatever the hours. */
export function daysAgo(date: Date, now = new Date()): number {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  // Rounded: a daylight-saving change makes one of the days 23 or 25 hours long.
  return Math.round((midnight(now) - midnight(date)) / 86_400_000);
}

/**
 * Splits a date-descending list into the reader's own calendar days.
 *
 * It used to cut into 24-hour slices, so at 9 a.m. a video from 10 a.m. the day
 * before was still "today", and everything past a week fell into "Older".
 */
export function groupByDay(videos: FeedVideo[]): FeedDay[] {
  const days = new Map<string, FeedDay>();
  for (const video of videos) {
    const date = video.published_at ? new Date(video.published_at) : null;
    const key = date ? dayKey(date) : 'undated';
    const day = days.get(key);
    if (day) day.videos.push(video);
    else days.set(key, { key, date, videos: [video] });
  }
  return [...days.values()];
}

export interface DayTotals {
  reading: number;
  /** Null as soon as one length is unknown: a partial total would be wrong. */
  video: number | null;
}

/** Adds up the rounded minutes shown on the tiles, so the sum can be checked. */
export function dayTotals(videos: FeedVideo[]): DayTotals {
  let video: number | null = 0;
  let reading = 0;
  for (const v of videos) {
    reading += v.reading_minutes ?? 0;
    video = video === null || !v.duration_seconds ? null : video + shownMinutes(v.duration_seconds);
  }
  return { reading, video };
}
