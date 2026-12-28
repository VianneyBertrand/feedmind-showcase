import { NextRequest, NextResponse } from 'next/server';
import { fetchQuery } from 'convex/nextjs';
import { api } from '../../../../../convex/_generated/api';
import type { SummaryDepth } from '@/types/summary';
import { SUMMARY_DEPTHS } from '@/types/summary';
import { internalSecret } from '@/lib/internal-secret';
import { reportError } from '@/lib/report-error';

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * GET /api/summary/cached?videoId=X&depth=rapide
 *
 * Read-only endpoint — returns a pre-generated summary from Convex cache.
 * No generation, no streaming. Returns 404 if not found.
 */
export async function GET(request: NextRequest): Promise<NextResponse> {
  const { searchParams } = request.nextUrl;
  const videoId = searchParams.get('videoId');
  const rawDepth = searchParams.get('depth') ?? 'rapide';

  if (!videoId || !VIDEO_ID_REGEX.test(videoId)) {
    return NextResponse.json({ error: 'Invalid videoId.' }, { status: 400 });
  }

  const depth = rawDepth as SummaryDepth;
  if (!SUMMARY_DEPTHS.includes(depth)) {
    return NextResponse.json({ error: 'Invalid depth.' }, { status: 400 });
  }

  try {
    const result = await fetchQuery(api.cache.summaries.getByVideoId, {
      videoId,
      depth,
      secret: internalSecret(),
    });

    if (!result) {
      return NextResponse.json({ error: 'Summary not found in cache.' }, { status: 404 });
    }

    const parsed = JSON.parse(result.summary);

    return NextResponse.json(
      {
        summary: parsed,
        cached: true,
      },
      {
        headers: {
          // Cached summaries are immutable for the lifetime of the cache entry.
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    console.error('[summary/cached] Error:', err);
    await reportError(err, { route: 'summary/cached', reason: 'cache_unreadable' });
    return NextResponse.json({ error: 'Internal error.' }, { status: 500 });
  }
}
