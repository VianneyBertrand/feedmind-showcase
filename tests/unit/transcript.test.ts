import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Tests for convex/lib/transcript.ts helper functions.
 *
 * We test the exported fetchTranscript() by mocking global fetch to simulate
 * YouTube scraping, TranscriptAPI, and Supadata responses. This validates the
 * 3-tier fallback logic, XML parsing, and error handling without hitting real APIs.
 */

// We need to dynamically import so we can mock fetch before the module loads
let fetchTranscript: typeof import("../../convex/lib/transcript").fetchTranscript;
let TranscriptExtractionError: typeof import("../../convex/lib/transcript").TranscriptExtractionError;

beforeEach(async () => {
  vi.restoreAllMocks();
  // Reset module cache so each test gets fresh state
  vi.resetModules();
  const mod = await import("../../convex/lib/transcript");
  fetchTranscript = mod.fetchTranscript;
  TranscriptExtractionError = mod.TranscriptExtractionError;
});

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const YOUTUBE_HTML = (captionTracks: string) => `
  <html><body><script>
  var ytInitialPlayerResponse = {
    "playabilityStatus": { "status": "OK" },
    "captions": {
      "playerCaptionsTracklistRenderer": {
        "captionTracks": [${captionTracks}]
      }
    }
  };
  </script></body></html>
`;

const CAPTION_TRACK_EN = `{"baseUrl": "https://youtube.com/api/timedtext?lang=en", "languageCode": "en"}`;
const CAPTION_TRACK_FR = `{"baseUrl": "https://youtube.com/api/timedtext?lang=fr", "languageCode": "fr"}`;
const CAPTION_TRACK_ASR = `{"baseUrl": "https://youtube.com/api/timedtext?lang=en&kind=asr", "languageCode": "en", "kind": "asr"}`;

const TRANSCRIPT_XML = `<?xml version="1.0" encoding="utf-8"?>
<transcript>
  <text start="0.5" dur="3.2">Hello world</text>
  <text start="3.7" dur="2.1">This is a test</text>
</transcript>`;

const TRANSCRIPT_XML_ENTITIES = `<?xml version="1.0" encoding="utf-8"?>
<transcript>
  <text start="0" dur="1">It&amp;#39;s &amp;quot;great&amp;quot; &amp;amp; fun</text>
</transcript>`;

const TRANSCRIPT_API_RESPONSE = {
  transcript: [
    { text: "Hello from API", start: 0.5, duration: 3.2 },
    { text: "Second segment", start: 3.7, duration: 2.1 },
  ],
  language: "en",
};

const SUPADATA_RESPONSE = {
  content: [
    { text: "Hello from Supadata", offset: 500, duration: 3200, lang: "en" },
    { text: "Second segment", offset: 3700, duration: 2100, lang: "en" },
  ],
  lang: "en",
};

// ---------------------------------------------------------------------------
// YouTube scraping success
// ---------------------------------------------------------------------------

describe("fetchTranscript — YouTube scraping", () => {
  it("returns transcript from YouTube scraping (EN priority)", async () => {
    const fetchMock = vi.fn()
      // 1st call: YouTube page
      .mockResolvedValueOnce({
        ok: true,
        text: async () => YOUTUBE_HTML(`${CAPTION_TRACK_EN}, ${CAPTION_TRACK_FR}`),
      })
      // 2nd call: transcript XML
      .mockResolvedValueOnce({
        ok: true,
        text: async () => TRANSCRIPT_XML,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");

    expect(result.videoId).toBe("test-video-id");
    expect(result.language).toBe("en");
    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].text).toBe("Hello world");
    expect(result.segments[0].start).toBe(0.5);
    expect(result.segments[0].duration).toBe(3.2);
    expect(result.fullText).toBe("Hello world This is a test");
  });

  it("falls back to FR when EN is not available", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () => YOUTUBE_HTML(CAPTION_TRACK_FR),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => TRANSCRIPT_XML,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");
    expect(result.language).toBe("fr");
  });

  it("prefers manual captions over ASR", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () => YOUTUBE_HTML(`${CAPTION_TRACK_ASR}, ${CAPTION_TRACK_EN}`),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => TRANSCRIPT_XML,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");
    // Should pick the non-ASR EN track
    expect(result.language).toBe("en");
    // The second call should be to the non-ASR URL
    const xmlCallUrl = fetchMock.mock.calls[1][0] as string;
    expect(xmlCallUrl).not.toContain("kind=asr");
  });

  it("decodes XML entities correctly", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () => YOUTUBE_HTML(CAPTION_TRACK_EN),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => TRANSCRIPT_XML_ENTITIES,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");
    expect(result.segments[0].text).toBe(`It's "great" & fun`);
  });
});

// ---------------------------------------------------------------------------
// Fallback chain
// ---------------------------------------------------------------------------

describe("fetchTranscript — fallback chain", () => {
  it("falls back to TranscriptAPI when YouTube scraping fails", async () => {
    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");

    const fetchMock = vi.fn()
      // YouTube fails
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      // TranscriptAPI succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => TRANSCRIPT_API_RESPONSE,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");

    expect(result.videoId).toBe("test-video-id");
    expect(result.language).toBe("en");
    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].text).toBe("Hello from API");
    expect(result.fullText).toBe("Hello from API Second segment");
  });

  it("falls back to Supadata when both YouTube and TranscriptAPI fail", async () => {
    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");
    vi.stubEnv("SUPADATA_API_KEY", "test-key");

    const fetchMock = vi.fn()
      // YouTube fails
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      // TranscriptAPI fails
      .mockResolvedValueOnce({ ok: false, status: 500 })
      // Supadata succeeds
      .mockResolvedValueOnce({
        ok: true,
        json: async () => SUPADATA_RESPONSE,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");

    expect(result.videoId).toBe("test-video-id");
    expect(result.segments).toHaveLength(2);
    expect(result.segments[0].text).toBe("Hello from Supadata");
    // Supadata offsets are in ms, should be converted to seconds
    expect(result.segments[0].start).toBe(0.5);
    expect(result.segments[0].duration).toBe(3.2);
  });

  it("throws when all three strategies fail", async () => {
    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");
    vi.stubEnv("SUPADATA_API_KEY", "test-key");

    const fetchMock = vi.fn()
      // YouTube fails
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      // TranscriptAPI fails
      .mockResolvedValueOnce({ ok: false, status: 500 })
      // Supadata fails
      .mockResolvedValueOnce({ ok: false, status: 500 });

    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTranscript("test-video-id")).rejects.toThrow();
  });

  it("skips TranscriptAPI when TRANSCRIPT_API_KEY is not set", async () => {
    vi.stubEnv("SUPADATA_API_KEY", "test-key");
    delete process.env.TRANSCRIPT_API_KEY;

    const fetchMock = vi.fn()
      // YouTube fails
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      // Supadata succeeds (TranscriptAPI skipped because no key)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => SUPADATA_RESPONSE,
      });

    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchTranscript("test-video-id");
    expect(result.segments[0].text).toBe("Hello from Supadata");
    // Only 2 fetch calls: YouTube + Supadata (TranscriptAPI skipped)
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// Language preference — the cron could not express one before unification
// ---------------------------------------------------------------------------

describe("fetchTranscript — preferredLang", () => {
  it("tries the requested language before the default priority", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        text: async () => YOUTUBE_HTML(`${CAPTION_TRACK_EN}, ${CAPTION_TRACK_FR}`),
      })
      .mockResolvedValueOnce({ ok: true, text: async () => TRANSCRIPT_XML });

    vi.stubGlobal("fetch", fetchMock);

    // EN is first in DEFAULT_LANGUAGE_PRIORITY and first in the track list;
    // only an honoured preference can produce FR here.
    const result = await fetchTranscript("test-video-id", "fr");
    expect(result.language).toBe("fr");
  });

  it("passes the language through to the paid fallback", async () => {
    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => TRANSCRIPT_API_RESPONSE });

    vi.stubGlobal("fetch", fetchMock);

    await fetchTranscript("test-video-id", "fr");

    const url = new URL(fetchMock.mock.calls[1][0] as string);
    expect(url.searchParams.get("lang")).toBe("fr");
  });

  it("sends the watch URL as a single well-formed video_url parameter", async () => {
    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => TRANSCRIPT_API_RESPONSE });

    vi.stubGlobal("fetch", fetchMock);

    await fetchTranscript("dQw4w9WgXcQ");

    const url = new URL(fetchMock.mock.calls[1][0] as string);
    expect(url.searchParams.get("video_url")).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    );
    expect([...url.searchParams.keys()]).toEqual(["video_url"]);
  });
});

// ---------------------------------------------------------------------------
// Error cases
// ---------------------------------------------------------------------------

describe("fetchTranscript — error cases", () => {
  it("throws on unavailable video (LOGIN_REQUIRED)", async () => {
    const html = `<html><body><script>
      var ytInitialPlayerResponse = {
        "playabilityStatus": { "status": "LOGIN_REQUIRED" }
      };
    </script></body></html>`;

    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");
    vi.stubEnv("SUPADATA_API_KEY", "test-key");

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: async () => html })
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: false, status: 500 });

    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTranscript("private-video")).rejects.toThrow();
  });

  it("does not retry a rate-limited track fetch", async () => {
    // The Convex copy used to retry any thrown error, including HTTP failures,
    // which doubled the request count against YouTube exactly when it was
    // already refusing. A 429 is a decided outcome: fall through, don't insist.
    delete process.env.TRANSCRIPT_API_KEY;
    delete process.env.SUPADATA_API_KEY;

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: async () => YOUTUBE_HTML(CAPTION_TRACK_EN) })
      .mockResolvedValueOnce({ ok: false, status: 429 });

    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTranscript("rate-limited")).rejects.toThrow();

    // Page + one XML attempt. A retry would make it 3.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("surfaces RATE_LIMITED so callers can map it to a 429", async () => {
    // /api/summarize branches on `reason`; a plain Error
    // would collapse a rate limit into a generic 404/500.
    vi.stubEnv("SUPADATA_API_KEY", "test-key");
    delete process.env.TRANSCRIPT_API_KEY;

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      .mockResolvedValueOnce({ ok: false, status: 429 });

    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTranscript("rate-limited")).rejects.toMatchObject({
      name: "TranscriptExtractionError",
      reason: "RATE_LIMITED",
    });
  });

  it("tags a missing transcript as TRANSCRIPT_NOT_FOUND, not a network error", async () => {
    vi.stubEnv("SUPADATA_API_KEY", "test-key");
    delete process.env.TRANSCRIPT_API_KEY;

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 403, text: async () => "" })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ content: [] }) });

    vi.stubGlobal("fetch", fetchMock);

    const err = await fetchTranscript("no-transcript").catch((e) => e);
    expect(err).toBeInstanceOf(TranscriptExtractionError);
    expect(err.reason).toBe("TRANSCRIPT_NOT_FOUND");
  });

  it("throws on video with no captions", async () => {
    const html = `<html><body><script>
      var ytInitialPlayerResponse = {
        "playabilityStatus": { "status": "OK" },
        "captions": {
          "playerCaptionsTracklistRenderer": {
            "captionTracks": []
          }
        }
      };
    </script></body></html>`;

    vi.stubEnv("TRANSCRIPT_API_KEY", "test-key");
    vi.stubEnv("SUPADATA_API_KEY", "test-key");

    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, text: async () => html })
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: false, status: 500 });

    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchTranscript("no-captions")).rejects.toThrow();
  });
});
