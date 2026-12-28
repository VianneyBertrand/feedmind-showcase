'use client';

import ReactMarkdown from 'react-markdown';
import { preprocessMarkdown, sanitizeStreamingMarkdown, mdComponents } from '@/lib/markdown/utils';

/**
 * A summary, rendered.
 *
 * The same stored row is read from two places — the feed dialog and the public
 * page reached from a digest email — and the block that turns it into markup was
 * written out four times. This is the single answer to "what does a summary look
 * like": same typography, same component map, same preprocessing, whichever
 * surface mounts it.
 *
 * `streaming` swaps in the half-token-tolerant sanitizer and shows the caret.
 * Mid-stream text ends on an unbalanced `**` often enough that rendering it raw
 * makes the page flicker between bold and not.
 */
export function SummaryMarkdown({
  content,
  streaming = false,
}: {
  content: string;
  streaming?: boolean;
}) {
  const source = streaming
    ? sanitizeStreamingMarkdown(preprocessMarkdown(content))
    : preprocessMarkdown(content);

  return (
    <div className="space-y-md">
      <ReactMarkdown components={mdComponents}>{source}</ReactMarkdown>
      {streaming && (
        <span className="inline-block w-0.5 h-4 bg-foreground animate-pulse ml-xxs" />
      )}
    </div>
  );
}
