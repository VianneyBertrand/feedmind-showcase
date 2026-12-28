/**
 * YouTube transcript fetching — the single owner of the fallback chain.
 *
 * Two consumers, one implementation:
 * - Convex "use node" actions (autoSummarize, dailyDigest)
 * - the Next.js route /api/summarize, which imports this file
 *
 * The import goes Next → Convex, never the reverse: the Convex runtime is the
 * more constrained of the two (no `@/` alias, deploy-time typecheck), so a
 * module that satisfies it satisfies both. Keep it free of imports from src/.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TranscriptSegment {
  /** The text content of this segment. */
  text: string;
  /** Start time in seconds from the beginning of the video. */
  start: number;
  /** Duration of this segment in seconds. */
  duration: number;
}

export interface Transcript {
  /** The YouTube video ID this transcript belongs to. */
  videoId: string;
  /** Language code of the transcript (e.g., "en", "fr"). */
  language: string;
  /** Ordered list of timed transcript segments. */
  segments: TranscriptSegment[];
  /** Full transcript text concatenated from all segments. */
  fullText: string;
}

export type TranscriptFailureReason =
  | "VIDEO_NOT_FOUND"
  | "TRANSCRIPT_NOT_FOUND"
  | "LANGUAGE_NOT_AVAILABLE"
  | "RATE_LIMITED"
  | "NETWORK_ERROR";

/**
 * Error thrown when transcript extraction fails.
 *
 * `reason` is the machine-readable part: /api/summarize maps it to a status
 * code, and the retry logic uses it to tell "this video has no transcript"
 * (permanent) from "the network hiccuped" (worth another attempt).
 */
export class TranscriptExtractionError extends Error {
  constructor(
    message: string,
    public readonly reason: TranscriptFailureReason
  ) {
    super(message);
    this.name = "TranscriptExtractionError";
  }
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const WEB_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const RE_XML_TRANSCRIPT = /<text start="([^"]*)" dur="([^"]*)">([^<]*)<\/text>/g;

/** Preferred language order when no explicit language is requested. */
const DEFAULT_LANGUAGE_PRIORITY = ["en", "fr"];

const MAX_RETRIES = 1;

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Decodes XML entities (&amp;, &#39;, etc.) in transcript text. */
function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;#39;/g, "'")
    .replace(/&amp;quot;/g, '"')
    .replace(/&amp;amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n/g, " ");
}

/** Concatenates transcript segments into a single text string. */
function buildFullText(segments: TranscriptSegment[]): string {
  return segments.map((s) => s.text).join(" ");
}

/**
 * Extracts ytInitialPlayerResponse JSON from YouTube HTML.
 * Uses indexOf-based bracket matching instead of fragile regex for nested JSON.
 */
function extractPlayerResponse(html: string): Record<string, unknown> | null {
  const marker = "ytInitialPlayerResponse";
  const idx = html.indexOf(marker);
  if (idx === -1) return null;

  const braceStart = html.indexOf("{", idx + marker.length);
  if (braceStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = braceStart; i < html.length; i++) {
    const ch = html[i];
    if (escape) { escape = false; continue; }
    if (ch === "\\" && inString) { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(braceStart, i + 1));
        } catch (err) {
          // The caller treats null as "no player response" and raises a
          // TranscriptExtractionError, so the fallback chain still runs.
          console.warn(
            "[transcript] ytInitialPlayerResponse is not valid JSON:",
            err instanceof Error ? err.message : err
          );
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * Fetches caption tracks by scraping the YouTube watch page.
 * Extracts ytInitialPlayerResponse which contains caption track data.
 * This replaced the InnerTube ANDROID client which Google blocked (FAILED_PRECONDITION).
 */
async function fetchCaptionTracks(videoId: string): Promise<CaptionTrack[]> {
  const response = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
    headers: {
      "User-Agent": WEB_USER_AGENT,
      "Accept-Language": "en-US,en;q=0.9",
      Cookie: "CONSENT=YES+1",
    },
  });

  if (!response.ok) {
    throw new TranscriptExtractionError(
      `YouTube returned ${response.status} for video "${videoId}".`,
      "NETWORK_ERROR"
    );
  }

  const data = extractPlayerResponse(await response.text());

  if (!data) {
    throw new TranscriptExtractionError(
      `Could not extract player data for video "${videoId}".`,
      "NETWORK_ERROR"
    );
  }

  const playability = data.playabilityStatus as Record<string, string> | undefined;
  const status = playability?.status;
  if (status === "ERROR" || status === "UNPLAYABLE") {
    throw new TranscriptExtractionError(
      `Video "${videoId}" is unavailable or does not exist.`,
      "VIDEO_NOT_FOUND"
    );
  }
  if (status === "LOGIN_REQUIRED") {
    throw new TranscriptExtractionError(
      `Video "${videoId}" requires login.`,
      "VIDEO_NOT_FOUND"
    );
  }

  const captions = data.captions as Record<string, Record<string, unknown>> | undefined;
  const tracks = captions?.playerCaptionsTracklistRenderer?.captionTracks as
    | CaptionTrack[]
    | undefined;

  if (!tracks || tracks.length === 0) {
    throw new TranscriptExtractionError(
      `No transcripts available for video "${videoId}".`,
      "TRANSCRIPT_NOT_FOUND"
    );
  }

  return tracks;
}

/**
 * Fetches and parses the transcript XML for a given caption track URL.
 * Forces the classic srv1 XML format (<text> elements) for reliable parsing.
 *
 * Retries only what is worth retrying: a `TranscriptExtractionError` is a
 * decided outcome (rate limit, missing video, bad HTTP status) and is re-thrown
 * untouched. Retrying those would double the request count against YouTube at
 * exactly the moment it is already refusing us.
 */
async function fetchTrackXml(
  trackUrl: string,
  videoId: string,
  attempt = 0
): Promise<TranscriptSegment[]> {
  try {
    const url = trackUrl.replace(/&fmt=[^&]*/g, "") + "&fmt=srv1";

    const response = await fetch(url, {
      headers: { "User-Agent": WEB_USER_AGENT },
    });

    if (response.status === 429) {
      throw new TranscriptExtractionError(
        "Too many requests to YouTube. Please try again later.",
        "RATE_LIMITED"
      );
    }

    if (!response.ok) {
      throw new TranscriptExtractionError(
        `Failed to fetch transcript XML (HTTP ${response.status}).`,
        "NETWORK_ERROR"
      );
    }

    const xml = await response.text();

    const segments: TranscriptSegment[] = [];
    let match: RegExpExecArray | null;

    RE_XML_TRANSCRIPT.lastIndex = 0;
    while ((match = RE_XML_TRANSCRIPT.exec(xml)) !== null) {
      segments.push({
        start: parseFloat(match[1]),
        duration: parseFloat(match[2]),
        text: decodeXmlEntities(match[3]),
      });
    }

    return segments;
  } catch (error) {
    if (error instanceof TranscriptExtractionError) throw error;

    if (attempt < MAX_RETRIES) {
      return fetchTrackXml(trackUrl, videoId, attempt + 1);
    }

    const message = error instanceof Error ? error.message : String(error);
    throw new TranscriptExtractionError(
      `Failed to extract transcript for video "${videoId}": ${message}`,
      "NETWORK_ERROR"
    );
  }
}

/**
 * Selects the best caption track for a given language.
 * Prefers manual captions over auto-generated (asr).
 */
function selectTrack(tracks: CaptionTrack[], lang: string): CaptionTrack | null {
  return (
    tracks.find((t) => t.languageCode === lang && t.kind !== "asr") ??
    tracks.find((t) => t.languageCode === lang) ??
    null
  );
}

// ---------------------------------------------------------------------------
// Scraping (primary)
// ---------------------------------------------------------------------------

async function fetchTranscriptViaScraping(
  videoId: string,
  preferredLang?: string
): Promise<Transcript> {
  const tracks = await fetchCaptionTracks(videoId);

  const languages = preferredLang
    ? [preferredLang, ...DEFAULT_LANGUAGE_PRIORITY.filter((l) => l !== preferredLang)]
    : DEFAULT_LANGUAGE_PRIORITY;

  for (const lang of languages) {
    const track = selectTrack(tracks, lang);
    if (!track) continue;

    const segments = await fetchTrackXml(track.baseUrl, videoId);
    if (segments.length === 0) continue;

    return {
      videoId,
      language: track.languageCode,
      segments,
      fullText: buildFullText(segments),
    };
  }

  // Fall back to the first available track
  for (const track of tracks) {
    const segments = await fetchTrackXml(track.baseUrl, videoId);
    if (segments.length === 0) continue;

    return {
      videoId,
      language: track.languageCode,
      segments,
      fullText: buildFullText(segments),
    };
  }

  throw new TranscriptExtractionError(
    `No transcript content available for video "${videoId}".`,
    "TRANSCRIPT_NOT_FOUND"
  );
}

// ---------------------------------------------------------------------------
// TranscriptAPI (primary paid fallback)
// ---------------------------------------------------------------------------

interface TranscriptApiSegment {
  text: string;
  start: number;
  duration: number;
}

async function fetchTranscriptViaTranscriptApi(
  videoId: string,
  preferredLang?: string
): Promise<Transcript> {
  const apiKey = process.env.TRANSCRIPT_API_KEY;
  if (!apiKey) {
    throw new TranscriptExtractionError(
      "TRANSCRIPT_API_KEY not configured.",
      "NETWORK_ERROR"
    );
  }

  const url = new URL("https://transcriptapi.com/api/v2/youtube/transcript");
  url.searchParams.set("video_url", `https://www.youtube.com/watch?v=${videoId}`);
  if (preferredLang) {
    url.searchParams.set("lang", preferredLang);
  }

  const response = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${apiKey}` },
  });

  if (response.status === 429) {
    throw new TranscriptExtractionError(
      "TranscriptAPI rate limit reached.",
      "RATE_LIMITED"
    );
  }

  if (!response.ok) {
    throw new TranscriptExtractionError(
      `TranscriptAPI returned ${response.status} for video "${videoId}".`,
      "NETWORK_ERROR"
    );
  }

  const data = await response.json();
  const content: TranscriptApiSegment[] = data.transcript ?? [];

  if (content.length === 0) {
    throw new TranscriptExtractionError(
      `No transcript returned by TranscriptAPI for video "${videoId}".`,
      "TRANSCRIPT_NOT_FOUND"
    );
  }

  const segments: TranscriptSegment[] = content.map((s) => ({
    start: s.start,
    duration: s.duration,
    text: s.text,
  }));

  return {
    videoId,
    language: data.language ?? preferredLang ?? "auto",
    segments,
    fullText: buildFullText(segments),
  };
}

// ---------------------------------------------------------------------------
// Supadata (last resort)
// ---------------------------------------------------------------------------

interface SupadataSegment {
  text: string;
  offset: number;
  duration: number;
  lang?: string;
}

async function fetchTranscriptViaSupadata(
  videoId: string,
  preferredLang?: string
): Promise<Transcript> {
  const apiKey = process.env.SUPADATA_API_KEY;
  if (!apiKey) {
    throw new TranscriptExtractionError(
      "SUPADATA_API_KEY not configured.",
      "NETWORK_ERROR"
    );
  }

  const url = new URL("https://api.supadata.ai/v1/transcript");
  url.searchParams.set("url", `https://www.youtube.com/watch?v=${videoId}`);
  if (preferredLang) {
    url.searchParams.set("lang", preferredLang);
  }

  const response = await fetch(url.toString(), {
    headers: { "x-api-key": apiKey },
  });

  if (response.status === 429) {
    throw new TranscriptExtractionError(
      "Supadata rate limit reached.",
      "RATE_LIMITED"
    );
  }

  if (!response.ok) {
    throw new TranscriptExtractionError(
      `Supadata API returned ${response.status} for video "${videoId}".`,
      "NETWORK_ERROR"
    );
  }

  const data = await response.json();
  const content: SupadataSegment[] = data.content ?? [];

  if (content.length === 0) {
    throw new TranscriptExtractionError(
      `No transcript returned by Supadata for video "${videoId}".`,
      "TRANSCRIPT_NOT_FOUND"
    );
  }

  const segments: TranscriptSegment[] = content.map((s) => ({
    start: s.offset / 1000,
    duration: s.duration / 1000,
    text: decodeXmlEntities(s.text),
  }));

  return {
    videoId,
    language: data.lang ?? preferredLang ?? "auto",
    segments,
    fullText: buildFullText(segments),
  };
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

/**
 * True when at least one word is spoken.
 *
 * Captions of a music-only video are a list of "[music]" tags. Sent to the
 * model, they came back as a summary explaining that there was nothing to
 * summarize, shown on the tile as if it were the takeaway.
 */
export function hasSpeech(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text.replace(/\[[^\]]*\]/g, ""));
}

/**
 * Fetches the transcript for a YouTube video.
 *
 * Strategy:
 * 1. Scrape the YouTube watch page for caption tracks.
 * 2. If scraping fails → TranscriptAPI (primary paid).
 * 3. If TranscriptAPI fails → Supadata (fallback paid).
 *
 * @param videoId - The YouTube video ID (11 characters).
 * @param preferredLang - Optional language code to try first.
 * @throws {TranscriptExtractionError} with a specific reason on failure.
 */
export async function fetchTranscript(
  videoId: string,
  preferredLang?: string
): Promise<Transcript> {
  const transcript = await fetchFromProviders(videoId, preferredLang);
  if (!hasSpeech(transcript.fullText)) {
    throw new TranscriptExtractionError(
      `No speech in the transcript of ${videoId}.`,
      "TRANSCRIPT_NOT_FOUND"
    );
  }
  return transcript;
}

async function fetchFromProviders(
  videoId: string,
  preferredLang?: string
): Promise<Transcript> {
  try {
    return await fetchTranscriptViaScraping(videoId, preferredLang);
  } catch (scrapingError) {
    console.warn(
      `[transcript] Scraping failed for ${videoId}, trying TranscriptAPI:`,
      scrapingError instanceof Error ? scrapingError.message : scrapingError
    );
  }

  try {
    return await fetchTranscriptViaTranscriptApi(videoId, preferredLang);
  } catch (transcriptApiError) {
    console.warn(
      `[transcript] TranscriptAPI failed for ${videoId}, trying Supadata:`,
      transcriptApiError instanceof Error ? transcriptApiError.message : transcriptApiError
    );
  }

  return fetchTranscriptViaSupadata(videoId, preferredLang);
}
