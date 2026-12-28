import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { getFunctionName } from 'convex/server';

/**
 * Wiring of /api/summarize's guards: who may trigger a paid generation.
 *
 * Mocked at module boundaries only — Convex calls, the auth token, the
 * transcript fetch, the Anthropic client. The route's own branching runs for
 * real, and each assertion checks whether the paid work was reached.
 */

const h = vi.hoisted(() => ({
  getToken: vi.fn(),
  queries: {} as Record<string, (args: Record<string, unknown>) => unknown>,
  mutations: {} as Record<string, (args: Record<string, unknown>) => unknown>,
  fetchTranscript: vi.fn(),
  create: vi.fn(),
  rateLimited: vi.fn(() => false),
  getVideoTitle: vi.fn(),
  getVideoDuration: vi.fn(),
  stream: vi.fn(),
  after: vi.fn(),
}));

vi.mock('convex/nextjs', () => ({
  fetchQuery: vi.fn(async (ref: unknown, args: Record<string, unknown>) => {
    const fn = h.queries[getFunctionName(ref as never)];
    if (!fn) throw new Error(`unexpected query ${getFunctionName(ref as never)}`);
    return fn(args);
  }),
  fetchMutation: vi.fn(async (ref: unknown, args: Record<string, unknown>) => {
    const fn = h.mutations[getFunctionName(ref as never)];
    if (!fn) throw new Error(`unexpected mutation ${getFunctionName(ref as never)}`);
    return fn(args);
  }),
}));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: h.after,
}));
vi.mock('@/lib/auth-server', () => ({ getToken: h.getToken }));
vi.mock('@/lib/internal-secret', () => ({ internalSecret: () => 'test-secret' }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => h.rateLimited }));
vi.mock('@/lib/youtube/title', () => ({ getVideoTitle: h.getVideoTitle }));
vi.mock('@/lib/youtube/duration', () => ({ getVideoDuration: h.getVideoDuration }));
vi.mock('@/lib/ai/provider', () => ({
  createAnthropicClient: () => ({ messages: { create: h.create, stream: h.stream } }),
}));
vi.mock('../../convex/lib/transcript', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../convex/lib/transcript')>()),
  fetchTranscript: h.fetchTranscript,
}));

const { POST } = await import('../../src/app/api/summarize/route');

const VIDEO_ID = 'dQw4w9WgXcQ';
const CACHED = { content: 'Cached body.', tldr: 'Cached.', rawContent: 'raw' };
const consumeGuestSummary = vi.fn();
const consumeSummary = vi.fn();
const giveBackSummary = vi.fn();
const setSummary = vi.fn();
const getSummary = vi.fn();

function post(body: Record<string, unknown>) {
  return POST(
    new NextRequest('http://localhost/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' },
      body: JSON.stringify({ videoId: VIDEO_ID, ...body }),
    })
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});

  h.rateLimited.mockReturnValue(false);
  h.getVideoTitle.mockResolvedValue('Title on YouTube');
  h.getVideoDuration.mockResolvedValue(600);
  consumeSummary.mockResolvedValue({ allowed: true });
  giveBackSummary.mockResolvedValue(null);
  setSummary.mockResolvedValue(null);
  h.getToken.mockResolvedValue(null); // guest unless a test says otherwise
  getSummary.mockResolvedValue(null);
  consumeGuestSummary.mockResolvedValue({ allowed: true });
  h.fetchTranscript.mockResolvedValue({ fullText: 'transcript', segments: [] });
  h.create.mockResolvedValue({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'TL;DR: x\n---\nBody.' }] });

  h.queries = {
    'auth:getCurrentUser': () => ({ userId: 'u1', email: 'u1@example.com', emailVerified: true }),
    'users:getProfile': () => ({ tier: 'pro' }),
    'cache/summaries:get': getSummary,
    'videos:getByVideoId': () => ({ title: 'Title in the database' }),
    'cache/transcripts:get': () => null,
  };
  h.mutations = {
    'usageTracking:consumeGuestSummary': consumeGuestSummary,
    'cache/transcripts:set': () => null,
    'cache/summaries:set': setSummary,
    'usageTracking:consumeSummary': consumeSummary,
    'usageTracking:giveBackSummary': giveBackSummary,
  };
});

describe('/api/summarize — guests', () => {
  it('ignores bypassCache: a cached summary is served, free, without spending budget', async () => {
    getSummary.mockResolvedValue({ summary: JSON.stringify(CACHED) });

    const res = await post({ bypassCache: true });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ summary: CACHED, cached: true });
    expect(consumeGuestSummary).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });

  it('spends one unit on a cache miss, keyed by a hash — never the raw IP', async () => {
    const res = await post({});

    expect(res.status).toBe(200);
    expect(consumeGuestSummary).toHaveBeenCalledTimes(1);
    const { ipHash } = consumeGuestSummary.mock.calls[0][0] as { ipHash: string };
    expect(ipHash).toMatch(/^[0-9a-f]{16}$/);
    expect(ipHash).not.toContain('203.0.113.9');
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it('answers 429 QUOTA_EXCEEDED when the budget refuses, before any paid work', async () => {
    consumeGuestSummary.mockResolvedValue({ allowed: false, reason: 'ip', limit: 20 });

    const res = await post({});

    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: 'QUOTA_EXCEEDED', limit: 20 });
    expect(h.fetchTranscript).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });

  it('fails closed with 503 when the budget cannot be checked', async () => {
    consumeGuestSummary.mockRejectedValue(new Error('Invalid internal secret'));

    const res = await post({});

    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(h.fetchTranscript).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe('/api/summarize — summary cache', () => {
  // A failed read used to count as a miss: with the cache unreachable, every
  // click on an already-summarized video paid the model again.
  it('answers 503 when the cache read fails, without spending budget or calling the model', async () => {
    getSummary.mockRejectedValue(new Error('Invalid internal secret'));

    const res = await post({});

    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('SERVICE_UNAVAILABLE');
    expect(consumeGuestSummary).not.toHaveBeenCalled();
    expect(h.fetchTranscript).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });

  it('regenerates when the stored row is not valid JSON: that is a real miss', async () => {
    getSummary.mockResolvedValue({ summary: 'not json' });

    const res = await post({});

    expect(res.status).toBe(200);
    expect(h.create).toHaveBeenCalledTimes(1);
  });
});

describe('/api/summarize — signed-in users', () => {
  beforeEach(() => {
    h.getToken.mockResolvedValue('tok');
  });

  it('a throwing profile lookup is a 503, not a silent guest', async () => {
    h.queries['users:getProfile'] = () => { throw new Error('ArgumentValidationError'); };

    const res = await post({});

    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(consumeGuestSummary).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });

  it('never touches the guest budget, and may still bypass the cache', async () => {
    getSummary.mockResolvedValue({ summary: JSON.stringify(CACHED) });

    const res = await post({ bypassCache: true });

    expect(res.status).toBe(200);
    expect(getSummary).not.toHaveBeenCalled();
    expect(consumeGuestSummary).not.toHaveBeenCalled();
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it('a free user over quota still gets the existing QUOTA_EXCEEDED 429', async () => {
    h.queries['users:getProfile'] = () => ({ tier: 'free' });
    consumeSummary.mockResolvedValue({ allowed: false, reason: 'total', limit: 50 });

    const res = await post({});

    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: 'QUOTA_EXCEEDED', limit: 50 });
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe('/api/summarize — an account whose email is not checked', () => {
  beforeEach(() => {
    h.getToken.mockResolvedValue('tok');
    h.queries['auth:getCurrentUser'] = () => ({ userId: 'u1', email: 'u1@example.com', emailVerified: false });
  });

  it.each([{}, { bypassCache: true }])('gets nothing paid (%j)', async (body) => {
    const res = await post(body);

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
    expect(consumeSummary).not.toHaveBeenCalled();
    expect(consumeGuestSummary).not.toHaveBeenCalled();
    expect(h.fetchTranscript).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });

  it('still reads the summaries that exist', async () => {
    getSummary.mockResolvedValue({ summary: JSON.stringify(CACHED) });
    expect(await (await post({})).json()).toEqual({ summary: CACHED, cached: true });
  });
});

describe('/api/summarize — the title in the prompt', () => {
  const prompt = () => JSON.stringify(h.create.mock.calls[0][0]);

  it('comes from the database, never from the request', async () => {
    const res = await post({ videoTitle: 'Forged title' });

    expect(res.status).toBe(200);
    expect(prompt()).toContain('Title in the database');
    expect(prompt()).not.toContain('Forged title');
    expect(h.getVideoTitle).not.toHaveBeenCalled();
  });

  it('comes from YouTube for a video we do not have', async () => {
    h.queries['videos:getByVideoId'] = () => null;
    await post({ videoTitle: 'Forged title' });
    expect(prompt()).toContain('Title on YouTube');
    expect(prompt()).not.toContain('Forged title');
  });

  it('stays empty when YouTube has none either', async () => {
    h.queries['videos:getByVideoId'] = () => null;
    h.getVideoTitle.mockResolvedValue(null);
    await post({ videoTitle: 'Forged title' });
    expect(prompt()).not.toContain('Forged title');
  });
});

describe('/api/summarize — the owner', () => {
  beforeEach(() => {
    vi.stubEnv('ADMIN_EMAILS', 'u1@example.com');
    h.getToken.mockResolvedValue('tok');
    h.rateLimited.mockReturnValue(true);
    h.queries['users:getProfile'] = () => ({ tier: 'free' });
    return () => vi.unstubAllEnvs();
  });

  it('has no limit: neither the free quota nor the hourly one', async () => {
    expect((await post({})).status).toBe(200);
    expect(consumeSummary).toHaveBeenCalledWith(expect.objectContaining({ limited: false }));
    expect(h.create).toHaveBeenCalledTimes(1);
  });

  it('is not whoever signed up with that address', async () => {
    h.queries['auth:getCurrentUser'] = () => ({ userId: 'u2', email: 'u1@example.com', emailVerified: false });
    expect((await post({})).status).toBe(429);
    expect(h.create).not.toHaveBeenCalled();
  });
});

describe('/api/summarize: what counts for a signed-in user', () => {
  beforeEach(() => {
    h.getToken.mockResolvedValue('tok');
    h.queries['users:getProfile'] = () => ({ tier: 'free' });
  });

  it('is counted before anything is paid', async () => {
    h.fetchTranscript.mockImplementation(async () => {
      expect(consumeSummary).toHaveBeenCalledWith({ userId: 'u1', short: false, limited: true, secret: 'test-secret' });
      return { fullText: 'transcript', segments: [] };
    });
    expect((await post({})).status).toBe(200);
    expect(giveBackSummary).not.toHaveBeenCalled();
  });

  it('a summary we already have does not count', async () => {
    getSummary.mockResolvedValue({ summary: JSON.stringify(CACHED) });
    await post({});
    expect(consumeSummary).not.toHaveBeenCalled();
    expect(h.getVideoDuration).not.toHaveBeenCalled();
  });

  it.each([[59, true], [60, false], [null, false]])('a length of %j s counts as short: %j', async (seconds, short) => {
    h.getVideoDuration.mockResolvedValue(seconds);
    await post({});
    expect(consumeSummary).toHaveBeenCalledWith(expect.objectContaining({ short }));
  });

  it('says when the day\'s short videos are used up', async () => {
    consumeSummary.mockResolvedValue({ allowed: false, reason: 'shorts', limit: 10 });
    const res = await post({});
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ code: 'SHORTS_LIMIT', limit: 10 });
    expect(h.fetchTranscript).not.toHaveBeenCalled();
  });

  it('fails closed with 503 when it cannot be counted', async () => {
    consumeSummary.mockRejectedValue(new Error('Invalid internal secret'));
    expect((await post({})).status).toBe(503);
    expect(h.fetchTranscript).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
  });

  it('is given back when the video has no transcript', async () => {
    h.fetchTranscript.mockRejectedValue(new Error('none'));
    await post({});
    expect(giveBackSummary).toHaveBeenCalledWith({ userId: 'u1', short: false, secret: 'test-secret' });
  });

  it('is given back when the model refuses the request', async () => {
    h.create.mockRejectedValue(new Error('credit balance too low'));
    expect((await post({})).status).toBe(502);
    expect(giveBackSummary).toHaveBeenCalledTimes(1);
  });
});

describe('/api/summarize, streamed', () => {
  const delta = (text: string) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } });
  const stream = () =>
    POST(
      new NextRequest('http://localhost/api/summarize', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'text/event-stream' },
        body: JSON.stringify({ videoId: VIDEO_ID }),
      })
    );

  beforeEach(() => {
    h.getToken.mockResolvedValue('tok');
  });

  it('closed before the end: still counted, finished and stored', async () => {
    const closed = Promise.withResolvers<void>();
    h.stream.mockReturnValue({
      async *[Symbol.asyncIterator]() {
        yield delta('Body.');
        await closed.promise;
        yield delta(' More.');
      },
      finalMessage: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Body. More.\n\n---\nTakeaway.' }] }),
    });

    const reader = (await stream()).body!.getReader();
    await reader.read();
    await reader.cancel();
    closed.resolve();
    await h.after.mock.calls[0][0]; // what keeps the server alive

    expect(consumeSummary).toHaveBeenCalledTimes(1);
    expect(giveBackSummary).not.toHaveBeenCalled();
    expect(setSummary).toHaveBeenCalledTimes(1);
    expect(console.error).not.toHaveBeenCalled();
  });

  it.each([
    ['before the first word: given back', [], 1],
    ['after: paid, so counted', [delta('Body.')], 0],
  ])('fails %s', async (_when, events, givenBack) => {
    h.stream.mockReturnValue({
      async *[Symbol.asyncIterator]() {
        yield* events;
        throw new Error('overloaded');
      },
    });
    expect(await (await stream()).text()).toContain('SUMMARIZATION_FAILED');
    expect(giveBackSummary).toHaveBeenCalledTimes(givenBack);
    expect(setSummary).not.toHaveBeenCalled();
  });
});
