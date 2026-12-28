import * as Sentry from '@sentry/nextjs';

interface ReportContext {
  /** Route that failed, without `/api/` (e.g. `stripe/webhook`). */
  route: string;
  /** Stable, greppable cause (e.g. `unknown_price`). */
  reason: string;
  level?: 'error' | 'warning';
}

/**
 * Sends to Sentry an error that a route handler has caught.
 *
 * `onRequestError` (src/instrumentation.ts) only sees errors that escape a
 * handler. Ours catch everything to answer with clean JSON, so without this
 * call a Stripe webhook that fails leaves one line in the Vercel logs and
 * nothing else.
 *
 * The flush is awaited: a serverless function can be frozen as soon as it has
 * answered, with the event still in memory. It only costs time on error paths,
 * two seconds at most. Never throws.
 */
export async function reportError(
  error: unknown,
  { route, reason, level = 'error' }: ReportContext
): Promise<void> {
  Sentry.captureException(error, { level, tags: { route, reason } });
  await Sentry.flush(2000);
}
