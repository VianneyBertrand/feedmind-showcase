/**
 * API request/response types for the FeedMind REST endpoints.
 *
 * Covers the AI summarization endpoint (EPIC-002) and the shared error shape.
 */

import type { ParsedSummary } from '../../convex/lib/summarize';

// ---------------------------------------------------------------------------
// Summarization: POST /api/summarize
// ---------------------------------------------------------------------------

/** Successful response from `POST /api/summarize`. */
export interface SummarizeResponse {
  /**
   * The summary exactly as stored in the cache, whichever transport produced
   * it (batch cron, digest cron, this route). See `ParsedSummary` in
   * `convex/lib/summarize.ts` — clients read `content`, never `rawContent`.
   */
  summary: ParsedSummary;
  /** Whether this response was served from the cache. */
  cached: boolean;
}

// ---------------------------------------------------------------------------
// Shared error shape
// ---------------------------------------------------------------------------

/** Standard error response returned by all API endpoints. */
export interface ApiError {
  /** Machine-readable error code (e.g., "INVALID_URL", "TRANSCRIPT_NOT_FOUND"). */
  code: string;
  /** Human-readable error description. */
  message: string;
}

// ---------------------------------------------------------------------------
// Error codes
// ---------------------------------------------------------------------------

/**
 * Known API error codes.
 * Using a const object instead of an enum for better tree-shaking.
 */
export const API_ERROR_CODES = {
  /** The provided URL is not a valid YouTube URL. */
  INVALID_URL: 'INVALID_URL',
  /** The video could not be found or is unavailable. */
  VIDEO_NOT_FOUND: 'VIDEO_NOT_FOUND',
  /** No transcript/captions are available for this video. */
  TRANSCRIPT_NOT_FOUND: 'TRANSCRIPT_NOT_FOUND',
  /** The video ID is missing or malformed. */
  MISSING_VIDEO_ID: 'MISSING_VIDEO_ID',
  /** Rate limit exceeded. */
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  /** An unexpected internal error occurred. */
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  /** AI summarization failed. */
  SUMMARIZATION_FAILED: 'SUMMARIZATION_FAILED',
  /** The requested AI model is unavailable. */
  MODEL_UNAVAILABLE: 'MODEL_UNAVAILABLE',
  /** The transcript is too long to process. */
  TRANSCRIPT_TOO_LONG: 'TRANSCRIPT_TOO_LONG',
  /** An invalid parameter was provided. */
  INVALID_PARAMETER: 'INVALID_PARAMETER',
  /** The caller's summary quota (free tier, or the guest budget) is spent. */
  QUOTA_EXCEEDED: 'QUOTA_EXCEEDED',
  /** The day's new summaries of videos under 60 seconds are spent. */
  SHORTS_LIMIT: 'SHORTS_LIMIT',
  /** A new summary costs money: this account must confirm its address first. */
  EMAIL_NOT_VERIFIED: 'EMAIL_NOT_VERIFIED',
  /**
   * A dependency the request cannot safely proceed without (auth lookup, quota
   * store) failed. Retryable; the request was not served in a degraded mode.
   */
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE',
} as const;
