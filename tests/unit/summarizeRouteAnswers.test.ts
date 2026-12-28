import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { getFunctionName } from 'convex/server';

/**
 * What /api/summarize does with the model's answer, streamed or not: a whole
 * summary is stored, anything else is not: stored summaries never expire, so
 * half of one would stay for good. Both count, because both were paid.
 */

const h = vi.hoisted(() => ({
  answer: { stop_reason: 'end_turn', text: '' },
  mutations: [] as string[],
}));

vi.mock('convex/nextjs', () => ({
  fetchQuery: vi.fn(async (ref: unknown) => {
    const name = getFunctionName(ref as never);
    if (name === 'auth:getCurrentUser') return { userId: 'u1', email: 'u1@example.com', emailVerified: true };
    if (name === 'users:getProfile') return { tier: 'pro' };
    return null;
  }),
  fetchMutation: vi.fn(async (ref: unknown) => {
    const name = getFunctionName(ref as never);
    h.mutations.push(name);
    return name === COUNT ? { allowed: true } : null;
  }),
}));
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: () => {},
}));
vi.mock('@/lib/auth-server', () => ({ getToken: async () => 'tok' }));
vi.mock('@/lib/internal-secret', () => ({ internalSecret: () => 'test-secret' }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => () => false }));
vi.mock('@/lib/youtube/duration', () => ({ getVideoDuration: async () => 600 }));
vi.mock('@/lib/ai/provider', () => {
  const message = () => ({
    stop_reason: h.answer.stop_reason,
    content: [{ type: 'text', text: h.answer.text }],
  });
  return {
    createAnthropicClient: () => ({
      messages: {
        create: async () => message(),
        stream: () => ({
          async *[Symbol.asyncIterator]() {
            yield { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'hidden' } };
            yield { type: 'content_block_delta', delta: { type: 'text_delta', text: h.answer.text } };
          },
          finalMessage: async () => message(),
        }),
      },
    }),
  };
});
vi.mock('../../convex/lib/transcript', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../convex/lib/transcript')>()),
  fetchTranscript: async () => ({ fullText: 'transcript', segments: [] }),
}));

const { POST } = await import('../../src/app/api/summarize/route');

async function ask(accept: string) {
  const res = await POST(
    new NextRequest('http://localhost/api/summarize', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept },
      body: JSON.stringify({ videoId: 'dQw4w9WgXcQ' }),
    })
  );
  return { status: res.status, body: await res.text() };
}

const COUNT = 'usageTracking:consumeSummary';
const GIVE_BACK = 'usageTracking:giveBackSummary';
const STORE = 'cache/summaries:set';
const effects = () => h.mutations.filter((name) => [COUNT, GIVE_BACK, STORE].includes(name));

beforeEach(() => {
  h.mutations = [];
  h.answer = { stop_reason: 'end_turn', text: 'Body.\n\n---\nTakeaway.' };
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe.each(['text/event-stream', 'application/json'])('/api/summarize as %s', (accept) => {
  it('stores and counts a whole summary', async () => {
    const { status, body } = await ask(accept);
    expect(status).toBe(200);
    expect(body).toContain('Body.');
    expect(body).not.toContain('hidden');
    expect(effects()).toEqual([COUNT, STORE]);
  });

  it.each([
    { stop_reason: 'max_tokens', text: 'Half a summ' },
    { stop_reason: 'refusal', text: '' },
    { stop_reason: 'end_turn', text: '' },
  ])('counts but does not store $stop_reason "$text", and says so', async (answer) => {
    h.answer = answer;
    const { status, body } = await ask(accept);
    expect(effects()).toEqual([COUNT]);
    expect(body).toContain('SUMMARIZATION_FAILED');
    expect(body).not.toContain('[DONE]');
    if (accept === 'application/json') expect(status).toBe(502);
  });
});
