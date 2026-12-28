/**
 * Parse YouTube Atom RSS feed XML and extract video entries.
 * Uses regex parsing — standard for simple Atom feeds, no XML parser dependency needed.
 */
export function parseAtomFeed(
  xml: string,
  channelId: string
): Array<{
  channelId: string;
  videoId: string;
  title: string;
  publishedAt?: string;
  thumbnailUrl?: string;
}> {
  const entries: Array<{
    channelId: string;
    videoId: string;
    title: string;
    publishedAt?: string;
    thumbnailUrl?: string;
  }> = [];

  const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
  let match;

  while ((match = entryRegex.exec(xml)) !== null) {
    const entry = match[1];

    const videoIdMatch = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!videoIdMatch) continue;

    const videoId = videoIdMatch[1].trim();

    const titleMatch = entry.match(/<title>([^<]*)<\/title>/);
    const title = titleMatch
      ? decodeXmlEntities(titleMatch[1].trim()).slice(0, 200)
      : videoId;

    const publishedMatch = entry.match(/<published>([^<]+)<\/published>/);
    const publishedAt = publishedMatch ? publishedMatch[1].trim() : undefined;

    const thumbnailUrl = `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

    entries.push({ channelId, videoId, title, publishedAt, thumbnailUrl });
  }

  return entries;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}
