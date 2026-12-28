import { after, NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { API_ERROR_CODES } from '@/types/api';
import type { SummarizeResponse, ApiError } from '@/types/api';
import type { SummaryFormat, SummaryDepth, SummaryLanguage } from '@/types/summary';
import { SUMMARY_DEPTHS } from '@/types/summary';
import { fetchQuery, fetchMutation } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import { fetchTranscript, TranscriptExtractionError } from '../../../../convex/lib/transcript';
import { createAnthropicClient } from '@/lib/ai/provider';
// The prompt, the model and the parse live in one module, shared with the
// Convex crons. This route is the streaming adapter over the same params.
import {
  buildSummaryRequest,
  readSummary,
  type ParsedSummary,
  type SummaryParams,
} from '../../../../convex/lib/summarize';
import { getToken } from '@/lib/auth-server';
import { getVideoDuration } from '@/lib/youtube/duration';
import { getVideoTitle } from '@/lib/youtube/title';
import { rateLimit } from '@/lib/rate-limit';
import { reportError } from '@/lib/report-error';
import { internalSecret } from '@/lib/internal-secret';
import { resolveCaller, parseAdminEmails } from '@/lib/auth/resolve-caller';
import { hashGuestIp, guestQuotaMessage } from '@/lib/guest-budget';
import type { GuestBudgetResult, SummaryBudgetResult } from '../../../../convex/usageTracking';

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

const isSummarizeRateLimited = rateLimit('summarize', {
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20, // 20 summaries per hour per IP
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

// v1 — one format, one depth, one language. The cache keeps the columns for
// schema stability; these are the only values ever written or read, by any
// transport (batch cron, digest cron, this route).
const CACHE_FORMAT: SummaryFormat = 'combined';
const CACHE_DEPTH: SummaryDepth = 'rapide';
const CACHE_LANGUAGE: SummaryLanguage = 'auto';

// ---------------------------------------------------------------------------
// Convex cache + quota wrappers
// ---------------------------------------------------------------------------

const cacheOps = {
  async getTranscript(videoId: string) {
    try {
      return await fetchQuery(api.cache.transcripts.get, { videoId, secret: internalSecret() });
    } catch (err) {
      // Treated as a miss: the transcript is fetched again (possibly a paid provider).
      console.warn(
        `[summarize] transcript cache read failed for ${videoId}:`,
        err instanceof Error ? err.message : err
      );
      return null;
    }
  },
  async setTranscript(videoId: string, transcript: { text: string; segments?: unknown[] }, language?: string) {
    try {
      await fetchMutation(api.cache.transcripts.set, {
        videoId, transcript: JSON.stringify(transcript), language, secret: internalSecret(),
      });
    } catch (err) {
      // Non-fatal: the next request for this video fetches the transcript again.
      console.warn(
        `[summarize] transcript cache write failed for ${videoId}:`,
        err instanceof Error ? err.message : err
      );
    }
  },
  /**
   * Null means "no summary stored". A read that FAILS throws: it is not a
   * miss. Treating it as one meant that with the cache unreachable (Convex
   * down, or `INTERNAL_API_SECRET` out of sync between Vercel and Convex)
   * every click on an already-summarized video paid the model again, spent
   * guest budget, and then failed to store the result too. The caller
   * answers 503 instead.
   */
  async getSummary(videoId: string) {
    const result = await fetchQuery(api.cache.summaries.get, {
      videoId, format: CACHE_FORMAT, depth: CACHE_DEPTH, language: CACHE_LANGUAGE,
      secret: internalSecret(),
    });
    if (!result) return null;
    try {
      return JSON.parse(result.summary) as ParsedSummary;
    } catch (err) {
      // A stored row that is not JSON is a genuine miss: regenerating
      // overwrites it.
      console.warn(
        `[summarize] stored summary for ${videoId} is not valid JSON, regenerating:`,
        err instanceof Error ? err.message : err
      );
      return null;
    }
  },
  async setSummary(videoId: string, summary: ParsedSummary) {
    try {
      await fetchMutation(api.cache.summaries.set, {
        videoId,
        format: CACHE_FORMAT,
        depth: CACHE_DEPTH,
        language: CACHE_LANGUAGE,
        summary: JSON.stringify(summary),
        secret: internalSecret(),
      });
    } catch (err) {
      // Non-fatal — the summary still reaches the user — but not silent: a
      // summary that streams and never lands means the next click pays for it
      // again, and the only symptom is a bill.
      console.warn(
        `[summarize] cache write failed for ${videoId}:`,
        err instanceof Error ? err.message : err
      );
    }
  },
};

/**
 * The title that goes in the prompt, always from YouTube: our own row, filled
 * from the RSS feed, or YouTube itself. Never from the request: the summary is
 * shared, so a made-up title would change what everyone reads.
 */
async function trustedTitle(videoId: string): Promise<string> {
  try {
    const video = await fetchQuery(api.videos.getByVideoId, { videoId });
    if (video?.title) return video.title;
  } catch (err) {
    // YouTube has the same title: ask it instead.
    console.warn(
      `[summarize] title lookup in the database failed for ${videoId}:`,
      err instanceof Error ? err.message : err
    );
  }
  return (await getVideoTitle(videoId)) ?? '';
}

/** One counted summary of a signed-in user, see `consumeSummary`. */
type Unit = { userId: string; short: boolean };

/** Nothing was paid to the model: the summary counted at the start is not lost. */
async function giveBack(unit: Unit | null): Promise<void> {
  if (!unit) return;
  try {
    await fetchMutation(api.usageTracking.giveBackSummary, { ...unit, secret: internalSecret() });
  } catch (err) {
    // The user is one summary short, and already sees that this one failed.
    console.error('[summarize] summary not given back:', err instanceof Error ? err.message : err);
  }
}

/** Under 60 seconds. Unknown counts as a regular video, the stricter side. */
async function isShortVideo(videoId: string): Promise<boolean> {
  const duration = await getVideoDuration(videoId);
  return duration !== null && duration < 60;
}

// ---------------------------------------------------------------------------
// POST /api/summarize
// ---------------------------------------------------------------------------

export async function POST(
  request: NextRequest
): Promise<NextResponse<SummarizeResponse | ApiError> | Response> {
  // Validate request body with Zod — protects against malformed input
  // (this endpoint is hit by guest browsers).
  const BodySchema = z.object({
    videoId: z.string().regex(VIDEO_ID_REGEX, 'Invalid videoId.'),
    format: z.string().optional(),
    depth: z.string().optional(),
    bypassCache: z.boolean().optional(),
  });

  let parsedBody: z.infer<typeof BodySchema>;
  try {
    const raw = await request.json();
    parsedBody = BodySchema.parse(raw);
  } catch (err) {
    const message = err instanceof z.ZodError
      ? err.issues[0]?.message ?? 'Invalid request body.'
      : 'Request body must be valid JSON.';
    return NextResponse.json(
      { code: API_ERROR_CODES.INVALID_PARAMETER, message },
      { status: 400 }
    );
  }

  const {
    videoId,
    depth: rawDepth,
    bypassCache,
  } = parsedBody;

  // videoId already validated by Zod schema above.

  // ---------------------------------------------------------------------------
  // Who is calling. A lookup that throws is a 503, never a silent "guest" —
  // see src/lib/auth/resolve-caller.ts for the months that cost.
  // ---------------------------------------------------------------------------
  const caller = await resolveCaller({
    getToken,
    fetchCurrentUser: (token) => fetchQuery(api.auth.getCurrentUser, {}, { token }),
    fetchProfile: (userId, token) => fetchQuery(api.users.getProfile, { userId }, { token }),
    adminEmails: parseAdminEmails(process.env.ADMIN_EMAILS),
  });

  if (caller.kind === 'error') {
    console.error(
      '[summarize] caller resolution failed; refusing rather than serving as guest:',
      caller.error
    );
    await reportError(caller.error, { route: 'summarize', reason: 'caller_resolution_failed' });
    return NextResponse.json(
      { code: API_ERROR_CODES.SERVICE_UNAVAILABLE, message: 'Service temporarily unavailable. Please try again in a moment.' },
      { status: 503 }
    );
  }

  // Rate limit. After the lookup above, because the owner has no limit.
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  const isAdmin = caller.kind === 'user' && caller.isAdmin;
  if (!isAdmin && isSummarizeRateLimited(ip)) {
    return NextResponse.json(
      { code: API_ERROR_CODES.RATE_LIMIT_EXCEEDED, message: 'Too many requests. Please try again later.' },
      { status: 429 }
    );
  }

  // Validate depth. The value is not used to pick a model — every transport
  // runs the same one — but an unknown value is still a malformed request.
  const requestedDepth: SummaryDepth = (rawDepth as SummaryDepth) ?? CACHE_DEPTH;
  if (!SUMMARY_DEPTHS.includes(requestedDepth)) {
    return NextResponse.json(
      { code: API_ERROR_CODES.INVALID_PARAMETER, message: `Invalid depth. Must be one of: ${SUMMARY_DEPTHS.join(', ')}.` },
      { status: 400 }
    );
  }

  // Check summary cache (unless bypassed) — before any AI call or transcript fetch.
  // A guest cannot bypass it: that would be a paid regeneration of a summary we
  // already hold, on demand, for an anonymous caller.
  // A read that fails is a 503, not a miss: see cacheOps.getSummary.
  if (!bypassCache || caller.kind === 'guest') {
    let cached: ParsedSummary | null;
    try {
      cached = await cacheOps.getSummary(videoId);
    } catch (err) {
      console.error(
        `[summarize] summary cache unreadable for ${videoId}; refusing rather than regenerating:`,
        err
      );
      await reportError(err, { route: 'summarize', reason: 'cache_unreadable' });
      return NextResponse.json(
        { code: API_ERROR_CODES.SERVICE_UNAVAILABLE, message: 'Service temporarily unavailable. Please try again in a moment.' },
        { status: 503 }
      );
    }
    if (cached) {
      return NextResponse.json({ summary: cached, cached: true });
    }
  }

  // Everything below is paid. A password sign-up proves nothing about the
  // address, so a script could otherwise take a new free quota at will.
  if (caller.kind === 'user' && !caller.emailVerified) {
    return NextResponse.json(
      { code: API_ERROR_CODES.EMAIL_NOT_VERIFIED, message: 'Confirm your email address to get new summaries.' },
      { status: 403 }
    );
  }

  // Guest budget — persistent, per IP and global, per UTC day. Spent here,
  // after the cache miss (cached summaries stay free and unlimited) and before
  // the transcript fetch and the model call, which are the paid work. Fails
  // closed: if the budget cannot be checked, a guest does not get a generation.
  if (caller.kind === 'guest') {
    let budget: GuestBudgetResult;
    try {
      budget = await fetchMutation(api.usageTracking.consumeGuestSummary, {
        ipHash: hashGuestIp(ip, internalSecret()),
        secret: internalSecret(),
      });
    } catch (err) {
      console.error('[summarize] guest budget unavailable; refusing generation:', err);
      await reportError(err, { route: 'summarize', reason: 'guest_budget_unavailable' });
      return NextResponse.json(
        { code: API_ERROR_CODES.SERVICE_UNAVAILABLE, message: 'Service temporarily unavailable. Please try again in a moment.' },
        { status: 503 }
      );
    }
    if (!budget.allowed) {
      return NextResponse.json(
        { code: API_ERROR_CODES.QUOTA_EXCEEDED, message: guestQuotaMessage(budget.reason), limit: budget.limit },
        { status: 429 }
      );
    }
  }

  // The same for a signed-in user, for the same reasons. Given back below when
  // the model was never paid.
  let unit: Unit | null = null;
  if (caller.kind === 'user') {
    const wanted: Unit = { userId: caller.userId, short: await isShortVideo(videoId) };
    let budget: SummaryBudgetResult;
    try {
      budget = await fetchMutation(api.usageTracking.consumeSummary, {
        ...wanted,
        limited: caller.tier === 'free',
        secret: internalSecret(),
      });
    } catch (err) {
      console.error('[summarize] summary limit unavailable; refusing generation:', err);
      await reportError(err, { route: 'summarize', reason: 'summary_limit_unavailable' });
      return NextResponse.json(
        { code: API_ERROR_CODES.SERVICE_UNAVAILABLE, message: 'Service temporarily unavailable. Please try again in a moment.' },
        { status: 503 }
      );
    }
    if (!budget.allowed) {
      const shorts = budget.reason === 'shorts';
      return NextResponse.json(
        {
          code: shorts ? API_ERROR_CODES.SHORTS_LIMIT : API_ERROR_CODES.QUOTA_EXCEEDED,
          message: shorts ? 'Daily limit for short videos reached.' : 'Free summary limit reached.',
          limit: budget.limit,
        },
        { status: 429 }
      );
    }
    unit = wanted;
  }

  // Fetch transcript (check cache first, then YouTube)
  let transcript: Awaited<ReturnType<typeof fetchTranscript>>;
  try {
    const cachedTranscript = await cacheOps.getTranscript(videoId);
    if (cachedTranscript) {
      transcript = JSON.parse(cachedTranscript.transcript);
    } else {
      transcript = await fetchTranscript(videoId);
      // A write failure is logged by cacheOps, never thrown.
      await cacheOps.setTranscript(videoId, transcript as unknown as { text: string; segments?: unknown[] });
    }
  } catch (error) {
    await giveBack(unit);
    if (error instanceof TranscriptExtractionError) {
      // A video without captions is an ordinary answer. Every provider refusing
      // us is not: an empty balance or a quota shows up here first.
      if (error.reason === 'RATE_LIMITED' || error.reason === 'NETWORK_ERROR') {
        await reportError(error, {
          route: 'summarize',
          reason: 'transcript_providers_down',
          level: 'warning',
        });
      }
      // Only a video without captions is final. Told apart, or an outage would
      // read as "this video cannot be summarized".
      const missing = error.reason === 'TRANSCRIPT_NOT_FOUND';
      return NextResponse.json(
        {
          code: missing ? API_ERROR_CODES.TRANSCRIPT_NOT_FOUND : API_ERROR_CODES.SERVICE_UNAVAILABLE,
          message: error.message,
        },
        { status: error.reason === 'RATE_LIMITED' ? 429 : 404 }
      );
    }
    console.error(`[summarize] transcript step failed for ${videoId}:`, error);
    await reportError(error, { route: 'summarize', reason: 'transcript_failed' });
    return NextResponse.json(
      { code: API_ERROR_CODES.INTERNAL_ERROR, message: 'Failed to fetch transcript.' },
      { status: 500 }
    );
  }

  // Check if client wants streaming
  const acceptHeader = request.headers.get('accept') ?? '';
  const wantsStream = acceptHeader.includes('text/event-stream');

  const params = buildSummaryRequest(await trustedTitle(videoId), transcript.fullText);

  if (wantsStream) {
    return handleStreaming(params, videoId, unit);
  }

  return handleNonStreaming(params, videoId, unit);
}

// ---------------------------------------------------------------------------
// Non-streaming handler
// ---------------------------------------------------------------------------

async function handleNonStreaming(
  params: SummaryParams,
  videoId: string,
  unit: Unit | null
): Promise<NextResponse<SummarizeResponse | ApiError>> {
  let paid = false;
  try {
    const response = await createAnthropicClient().messages.create(params);
    paid = true;
    const summary = readSummary(response);
    await cacheOps.setSummary(videoId, summary);

    return NextResponse.json({ summary, cached: false });
  } catch (err) {
    if (!paid) await giveBack(unit);
    console.error(`[summarize] generation failed for ${videoId}:`, err instanceof Error ? err.message : err);
    await reportError(err, { route: 'summarize', reason: 'generation_failed' });
    return NextResponse.json(
      { code: API_ERROR_CODES.SUMMARIZATION_FAILED, message: 'AI summarization failed. Please try again.' },
      { status: 502 }
    );
  }
}

// ---------------------------------------------------------------------------
// Streaming handler (SSE)
// ---------------------------------------------------------------------------

function handleStreaming(
  params: SummaryParams,
  videoId: string,
  unit: Unit | null
): Response {
  const encoder = new TextEncoder();
  let reading = true;
  const finished = Promise.withResolvers<void>();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: string) => {
        if (reading) controller.enqueue(encoder.encode(`data: ${data}\n\n`));
      };
      let paid = false;
      try {
        const upstream = createAnthropicClient().messages.stream(params);

        for await (const event of upstream) {
          paid = true; // the first event: the model has read the transcript
          if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
            send(JSON.stringify(event.delta.text));
          }
        }

        // Persist before announcing completion. Writing after "[DONE]" means a
        // client that disconnects on the sentinel can race the write away, and
        // both catches here would swallow the loss without a trace.
        const final = await upstream.finalMessage();
        await cacheOps.setSummary(videoId, readSummary(final));

        send('[DONE]');
      } catch (err) {
        if (!paid) await giveBack(unit);
        console.error(`[summarize] streaming failed for ${videoId}:`, err instanceof Error ? err.message : err);
        send(JSON.stringify({ error: API_ERROR_CODES.SUMMARIZATION_FAILED, message: 'AI summarization failed.' }));
        await reportError(err, { route: 'summarize', reason: 'generation_failed' });
      } finally {
        if (reading) controller.close();
        finished.resolve();
      }
    },
    // The reader left. The summary is paid: finish and store it, so that opening
    // the video again later does not pay, and count, a second time.
    cancel() {
      reading = false;
    },
  });
  after(finished.promise); // or the server may stop once nobody listens

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
