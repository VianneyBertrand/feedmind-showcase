/**
 * YouTube video duration utility.
 * Uses YouTube Data API v3 to fetch video contentDetails and parse ISO 8601 duration.
 */
import { parseIsoDuration } from '../../../convex/lib/readingTime';

/**
 * Fetch the duration of a YouTube video in seconds.
 * Returns null if the API key is missing, the request fails, or the video has
 * no length yet (a live stream).
 */
export async function getVideoDuration(videoId: string): Promise<number | null> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;

  try {
    const url = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(videoId)}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) return null;

    const data = await res.json();
    const item = data.items?.[0];
    if (!item?.contentDetails?.duration) return null;

    return parseIsoDuration(item.contentDetails.duration);
  } catch (err) {
    // Callers treat null as "unknown duration". The URL carries the API key,
    // so only the message is logged.
    console.warn(
      `[youtube/duration] lookup failed for ${videoId}:`,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}
