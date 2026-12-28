// @vitest-environment jsdom

import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';

const t = (key: string) => key;
vi.mock('@/lib/i18n', () => ({ useTranslation: () => ({ t }) }));

import { useSummarize } from '@/hooks/useSummarize';

/** Answers the next request with this event stream. */
async function read(...events: unknown[]) {
  const body = events
    .map((event) => `data: ${event === '[DONE]' ? event : JSON.stringify(event)}\n\n`)
    .join('');
  vi.stubGlobal('fetch', async () =>
    new Response(body, { headers: { 'content-type': 'text/event-stream' } })
  );
  const { result } = renderHook(() => useSummarize());
  await act(() => result.current.summarize('dQw4w9WgXcQ', 'combined', 'rapide'));
  return result.current;
}

afterEach(() => vi.unstubAllGlobals());
vi.spyOn(console, 'error').mockImplementation(() => {});

describe('useSummarize, reading a stream', () => {
  it('shows a summary that finished', async () => {
    const state = await read('First ', 'second.', '[DONE]');
    expect(state.summary?.content).toBe('First second.');
    expect(state.error).toBeNull();
  });

  it('drops a summary that failed halfway, and says so', async () => {
    const state = await read('Half a summ', { error: 'SUMMARIZATION_FAILED', message: 'x' });
    expect(state).toMatchObject({ summary: null, streamedContent: '', isStreaming: false });
    expect(JSON.stringify(state.error)).toContain('errors.summary');
  });

  it('does not pass off a summary cut by the network as a whole one', async () => {
    const state = await read('Half a summ');
    expect(state).toMatchObject({ summary: null, streamedContent: '', isStreaming: false });
    expect(state.error).toEqual({ code: 'STREAM_CUT', message: 'summary.cut' });
  });

  it('says a lost network in the reader\'s words', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch');
    });
    const { result } = renderHook(() => useSummarize());
    await act(() => result.current.summarize('dQw4w9WgXcQ', 'combined', 'rapide'));
    expect(result.current.error?.message).toBe('errors.summary');
  });

  it('reads a connection that drops in the middle as cut, not as a try again', async () => {
    let sent = false;
    const body = new ReadableStream({
      pull(c) {
        if (sent) c.error(new TypeError('network error'));
        else c.enqueue(new TextEncoder().encode('data: "Half"\n\n'));
        sent = true;
      },
    });
    vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'content-type': 'text/event-stream' } }));
    const { result } = renderHook(() => useSummarize());
    await act(() => result.current.summarize('dQw4w9WgXcQ', 'combined', 'rapide'));
    expect(result.current.error?.code).toBe('STREAM_CUT');
    expect(result.current.isStreaming).toBe(false);
  });
});
