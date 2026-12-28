import { parseAtomFeed } from "./rss";

/**
 * The latest videos of a channel: YouTube's public RSS feed first, its
 * official API when the feed fails. The feed is free and has no limit, but it
 * goes down for hours at a time (503 on every channel on 2026-12-27).
 */

export type ChannelVideo = ReturnType<typeof parseAtomFeed>[number];
export type VideoSource = "rss" | "api";

/** What the RSS feed holds. The API is asked for the same number. */
const VIDEOS_PER_READ = 15;

/**
 * Backup reads per run of the fetch cron. One read costs one unit of the 10,000
 * YouTube gives for free each day, and the cron runs 48 times a day: 150 x 48 =
 * 7,200, which leaves the rest for video lengths. Channel search has an
 * allowance of its own (100 a day).
 * https://developers.google.com/youtube/v3/determine_quota_cost
 */
export const MAX_BACKUP_READS_PER_RUN = 150;

/** Backup reads per account and per day, for the channels it has just followed. */
export const MAX_BACKUP_READS_PER_USER = 20;

const CHANNEL_ID = /^UC[\w-]{22}$/;

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "unknown");

async function readRss(channelId: string): Promise<ChannelVideo[]> {
  const res = await fetch(
    `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(channelId)}`,
    { signal: AbortSignal.timeout(10_000) }
  );
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  // An error page served with a 200 would otherwise read as "no video".
  if (!xml.includes("<feed")) throw new Error("the answer is not a feed");
  return parseAtomFeed(xml, channelId).slice(0, VIDEOS_PER_READ);
}

type PlaylistItem = {
  snippet?: { title?: string };
  contentDetails?: { videoId?: string; videoPublishedAt?: string };
  status?: { privacyStatus?: string };
};

async function readApi(channelId: string): Promise<ChannelVideo[]> {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) throw new Error("YOUTUBE_API_KEY not configured");

  // Channel UCxxx keeps all its uploads, Shorts and live videos included like
  // the feed, in the playlist UUxxx.
  const params = new URLSearchParams({
    part: "snippet,contentDetails,status",
    playlistId: `UU${channelId.slice(2)}`,
    maxResults: String(VIDEOS_PER_READ),
  });
  // The key goes in a header: errors are stored, and a URL could end up in one.
  const res = await fetch(`https://www.googleapis.com/youtube/v3/playlistItems?${params}`, {
    headers: { "X-Goog-Api-Key": apiKey },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    // The reason tells a used-up allowance from a channel that is gone. The
    // body is not always JSON, and the status alone is still worth reporting.
    const body = (await res.json().catch(() => null)) as {
      error?: { errors?: { reason?: string }[] };
    } | null;
    const reason = body?.error?.errors?.[0]?.reason;
    throw new Error(`HTTP ${res.status}${reason ? ` ${reason}` : ""}`);
  }

  const data = (await res.json()) as { items?: PlaylistItem[] };
  if (!data.items) throw new Error("the answer has no list of videos");

  const videos: ChannelVideo[] = [];
  for (const { snippet, contentDetails, status } of data.items) {
    const videoId = contentDetails?.videoId;
    const publishedAt = contentDetails?.videoPublishedAt;
    // The playlist keeps a line for private and deleted videos. The feed does not.
    if (!videoId || !publishedAt || status?.privacyStatus !== "public") continue;
    videos.push({
      channelId,
      videoId,
      title: (snippet?.title?.trim() || videoId).slice(0, 200),
      // Written as the feed writes it, because dates are compared as text.
      publishedAt: publishedAt.replace(/(\.\d+)?Z$/, "+00:00"),
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    });
  }
  return videos.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
}

/**
 * Throws when neither source answers, with both reasons: an empty list always
 * means that the channel has no video.
 *
 * `beforeBackup` runs before each call to the API, and throws to refuse it.
 */
export async function readChannelVideos(
  channelId: string,
  beforeBackup: () => void | Promise<void>
): Promise<{ videos: ChannelVideo[]; source: VideoSource }> {
  let rssError: string;
  try {
    return { videos: await readRss(channelId), source: "rss" };
  } catch (err) {
    rssError = messageOf(err);
  }
  try {
    // Checked before a read is spent. Anyone can follow a made-up id, and a
    // longer one could name another of YouTube's playlists.
    if (!CHANNEL_ID.test(channelId)) throw new Error("not a channel id");
    await beforeBackup();
    return { videos: await readApi(channelId), source: "api" };
  } catch (err) {
    throw new Error(`RSS: ${rssError}; API: ${messageOf(err)}`);
  }
}
