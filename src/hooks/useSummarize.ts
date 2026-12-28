'use client';

import { useState, useCallback, useRef } from 'react';
import { useTranslation } from '@/lib/i18n';
import type { Summary, SummaryFormat, SummaryDepth } from '@/types';
import type { ApiError } from '@/types/api';

/** `code` is absent when the failure did not come from our API. */
export type SummarizeError = { code?: string; message: string };

/**
 * Maps the stored summary onto the view model the components consume.
 *
 * Reads `content` — the body with the TL;DR block already stripped — and never
 * `rawContent`, which still carries that block and is why the dialog rendered
 * the takeaway a second time under a horizontal rule.
 */
function toSummary(
  stored: { content?: string; tldr?: string } | null | undefined,
  meta: { videoId: string; format: SummaryFormat; depth: SummaryDepth }
): Summary | null {
  if (!stored) return null;

  return {
    videoId: meta.videoId,
    format: meta.format,
    depth: meta.depth,
    content: stored.content ?? '',
    tldr: stored.tldr ?? '',
    generatedAt: new Date().toISOString(),
  };
}

interface UseSummarizeReturn {
  summarize: (
    videoId: string,
    format: SummaryFormat,
    depth: SummaryDepth,
    bypassCache?: boolean,
  ) => Promise<void>;
  /** Fetch a pre-generated summary from cache. Returns true if found. */
  fetchCached: (videoId: string, depth: SummaryDepth) => Promise<boolean>;
  summary: Summary | null;
  isLoading: boolean;
  isStreaming: boolean;
  streamedContent: string;
  error: SummarizeError | null;
  cached: boolean;
  reset: () => void;
}

/** The connection dropped in the middle: the server goes on writing. */
export const STREAM_CUT = 'STREAM_CUT';

export function useSummarize(): UseSummarizeReturn {
  const { t } = useTranslation();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedContent, setStreamedContent] = useState('');
  const [error, setError] = useState<SummarizeError | null>(null);
  const [cached, setCached] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const reset = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setSummary(null);
    setIsLoading(false);
    setIsStreaming(false);
    setStreamedContent('');
    setError(null);
    setCached(false);
  }, []);

  const fetchCached = useCallback(
    async (videoId: string, depth: SummaryDepth): Promise<boolean> => {
      setIsLoading(true);
      setError(null);
      setSummary(null);
      setCached(false);

      try {
        const res = await fetch(`/api/summary/cached?videoId=${encodeURIComponent(videoId)}&depth=${encodeURIComponent(depth)}`);

        if (res.ok) {
          const data = await res.json();
          const stored = toSummary(data.summary, {
            videoId,
            format: 'combined' as SummaryFormat,
            depth,
          });
          if (stored) {
            setSummary(stored);
            setCached(true);
            setIsLoading(false);
            return true;
          }
        }

        // 404 or other — not cached
        setIsLoading(false);
        return false;
      } catch (err) {
        // Treated as "not cached": the caller then streams a fresh summary,
        // which reports its own errors. Logged so a broken cache route shows.
        console.error('[useSummarize] Cached summary lookup failed:', err);
        setIsLoading(false);
        return false;
      }
    },
    [],
  );

  const summarize = useCallback(
    async (
      videoId: string,
      format: SummaryFormat,
      depth: SummaryDepth,
      bypassCache = false,
    ) => {
      // Abort any in-flight request
      if (abortRef.current) {
        abortRef.current.abort();
      }

      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoading(true);
      setIsStreaming(false);
      setStreamedContent('');
      setSummary(null);
      setError(null);
      setCached(false);

      // Once the server is writing, a lost connection does not stop it.
      let reading = false;
      const cut = () => {
        setIsStreaming(false);
        setStreamedContent('');
        setError({ code: STREAM_CUT, message: t('summary.cut') });
      };

      try {
        const res = await fetch('/api/summarize', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({ videoId, format, depth, bypassCache }),
          signal: controller.signal,
        });

        if (!res.ok) {
          // An error body that is not JSON falls back to the status line below.
          const body = await res.json().catch(() => null);
          const { code, message } = (body ?? {}) as Partial<ApiError>;
          setError({ code, message: message ?? `Request failed (${res.status})` });
          setIsLoading(false);
          return;
        }

        // Check if response is a cached JSON response (not streaming)
        const contentType = res.headers.get('content-type') ?? '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          const stored = toSummary(data.summary, { videoId, format, depth });
          if (stored) setSummary(stored);
          setCached(!!data.cached);
          setIsLoading(false);
          return;
        }

        // Handle SSE streaming response
        if (!res.body) {
          setError({ message: t('errors.summary') });
          setIsLoading(false);
          return;
        }

        setIsLoading(false);
        setIsStreaming(true);

        reading = true;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });

          const parts = buffer.split('\n\n');
          // Keep the last incomplete chunk in the buffer
          buffer = parts.pop() ?? '';

          for (const part of parts) {
            const lines = part.split('\n');

            // Skip SSE parts with named events (e.g. "event: metadata")
            const hasNamedEvent = lines.some((l) => l.startsWith('event: '));
            if (hasNamedEvent) continue;

            for (const line of lines) {
              if (!line.startsWith('data: ')) continue;

              const payload = line.slice(6);

              if (payload === '[DONE]') {
                setIsStreaming(false);
                // Build summary directly from streamed content — no follow-up fetch needed
                setSummary({
                  videoId,
                  format,
                  depth,
                  content: accumulated,
                  tldr: '',
                  generatedAt: new Date().toISOString(),
                });
                return;
              }

              let parsed: unknown;
              try {
                parsed = JSON.parse(payload);
              } catch {
                // Not valid JSON — accumulate raw payload as fallback
              }
              if (parsed && typeof parsed === 'object' && 'summary' in parsed) {
                const data = parsed as Record<string, unknown>;
                const stored = toSummary(
                  data.summary as { content?: string; tldr?: string },
                  { videoId, format, depth }
                );
                if (stored) setSummary(stored);
                setCached(!!data.cached);
                setIsStreaming(false);
                return;
              }
              // The generation failed, perhaps halfway: the text received so
              // far is dropped. The server is done with it: asking again is safe.
              if (parsed && typeof parsed === 'object' && 'error' in parsed) {
                setStreamedContent('');
                setIsStreaming(false);
                setError({ message: t('errors.summary') });
                return;
              }
              // Parsed successfully as a string chunk — accumulate the decoded value
              if (typeof parsed === 'string') {
                accumulated += parsed;
                setStreamedContent(accumulated);
                continue;
              }

              // Accumulate streamed text (fallback for non-JSON payloads)
              accumulated += payload;
              setStreamedContent(accumulated);
            }
          }
        }

        // No end marker: the connection was cut. Half a summary must not pass
        // for a whole one.
        cut();
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return; // Request was intentionally aborted
        }
        console.error('[useSummarize] No summary:', err);
        // A connection usually drops as a read that throws, not as a clean end.
        if (reading) return cut();
        // What failed is for the console: the reader gets words in their language.
        setError({ message: t('errors.summary') });
        setIsStreaming(false);
      } finally {
        setIsLoading(false);
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [t],
  );

  return {
    summarize,
    fetchCached,
    summary,
    isLoading,
    isStreaming,
    streamedContent,
    error,
    cached,
    reset,
  };
}
