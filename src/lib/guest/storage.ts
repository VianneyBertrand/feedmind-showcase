/**
 * localStorage helpers for guest users.
 * All keys are prefixed with 'yt-guest-' to avoid collisions.
 */

// --- Types ---

export interface GuestSummary {
  video_id: string;
  title: string;
  content: string;
  format: string;
  created_at: string;
}

export type GuestFeedStatus = 'new' | 'summarized';

// --- Keys ---

const KEYS = {
  summaries: 'yt-guest-summaries',
  feedStatus: 'yt-guest-feed-status',
  dismissed: 'yt-guest-dismissed',
} as const;

// --- Helpers ---

function getJSON<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    // Storage blocked (private mode, disabled cookies) or a corrupted value:
    // the guest starts from the default, which is all this data ever was.
    return fallback;
  }
}

function setJSON<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked (private mode): guest data is a convenience,
    // the session keeps working without it.
  }
}

// --- Guest Summaries ---

function getGuestSummaries(): GuestSummary[] {
  return getJSON<GuestSummary[]>(KEYS.summaries, []);
}

// --- Feed Status ---

export function getGuestFeedStatuses(): Record<string, GuestFeedStatus> {
  return getJSON<Record<string, GuestFeedStatus>>(KEYS.feedStatus, {});
}

export function setGuestFeedStatus(videoId: string, status: GuestFeedStatus): void {
  const current = getGuestFeedStatuses();
  current[videoId] = status;
  setJSON(KEYS.feedStatus, current);
}

// --- Check if guest data exists (for migration) ---

export function hasGuestData(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    localStorage.getItem(KEYS.summaries) !== null ||
    localStorage.getItem(KEYS.feedStatus) !== null
  );
}

// --- Get all guest data for migration ---

export function getAllGuestData() {
  return {
    summaries: getGuestSummaries(),
    feedStatuses: getGuestFeedStatuses(),
  };
}

// --- Clear all guest data after migration ---

export function clearAllGuestData(): void {
  if (typeof window === 'undefined') return;
  Object.values(KEYS).forEach((key) => localStorage.removeItem(key));
}
