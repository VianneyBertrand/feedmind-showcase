export type RankableVideo = {
  videoId: string;
  title: string;
  publishedAt?: string;
};

/**
 * Merges exact-title matches and vector matches into one ranked list.
 *
 * Title matches come first: when someone types a remembered title, an exact
 * substring hit is a stronger signal than any cosine score. Vector-only
 * results follow, by descending similarity. Deduplicated by videoId.
 *
 * Pure function — safe to use in queries.
 */
export function rankResults<T extends RankableVideo>(
  videos: T[],
  scores: Map<string, number>,
  query: string,
): T[] {
  const needle = query.trim().toLowerCase();

  const titleMatches: T[] = [];
  const vectorMatches: T[] = [];

  for (const video of videos) {
    if (needle && video.title.toLowerCase().includes(needle)) {
      titleMatches.push(video);
    } else if (scores.has(video.videoId)) {
      vectorMatches.push(video);
    }
  }

  titleMatches.sort((a, b) =>
    (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""),
  );
  vectorMatches.sort(
    (a, b) => (scores.get(b.videoId) ?? 0) - (scores.get(a.videoId) ?? 0),
  );

  return [...titleMatches, ...vectorMatches];
}
