/**
 * A video's title as YouTube gives it, without a key or a quota (oEmbed).
 *
 * Null when YouTube does not answer with one: a private video, a video that
 * cannot be embedded, an outage. The prompt then follows the transcript.
 */
export async function getVideoTitle(videoId: string): Promise<string | null> {
  const page = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
  try {
    const res = await fetch(`https://www.youtube.com/oembed?url=${page}&format=json`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      console.warn(`[youtube/title] lookup for ${videoId} returned ${res.status}`);
      return null;
    }
    const { title } = (await res.json()) as { title?: unknown };
    return typeof title === 'string' && title.trim() ? title.trim().slice(0, 200) : null;
  } catch (err) {
    console.warn(
      `[youtube/title] lookup failed for ${videoId}:`,
      err instanceof Error ? err.message : err
    );
    return null;
  }
}
