/**
 * Summary-related types for the AI Summarization Engine (EPIC-002).
 *
 * Covers summary formats, depth levels, model configuration,
 * and the core Summary data structure.
 */

/**
 * Summary output format.
 *
 * v1 ships a single "combined" format (short narrative + bold-claim takeaways),
 * so every summary renders identically. Kept as a named type (rather than a bare
 * string) to document intent at the call sites and the cache key.
 */
export type SummaryFormat = 'combined';

/**
 * Summarization depth levels mapped to AI models.
 *
 * - `rapide`   — Claude Haiku (fast, low cost)
 * - `standard` — Claude Sonnet (balanced quality/cost)
 */
export type SummaryDepth = 'rapide' | 'standard';

/**
 * A generated summary for a YouTube video.
 */
export interface Summary {
  /** The YouTube video ID this summary belongs to. */
  videoId: string;
  /** The format used to generate this summary. */
  format: SummaryFormat;
  /** The depth/model used to generate this summary. */
  depth: SummaryDepth;
  /** The main summary content (markdown-formatted). */
  content: string;
  /** One-sentence TL;DR (always present, max ~200 chars). */
  tldr: string;
  /** ISO 8601 timestamp when this summary was generated. */
  generatedAt: string;
}

/** Valid summary depth values for runtime validation. */
export const SUMMARY_DEPTHS: readonly SummaryDepth[] = [
  'rapide',
  'standard',
] as const;

/**
 * Available summary output languages.
 * 'auto' means respond in the same language as the transcript.
 */
export type SummaryLanguage = 'auto' | 'en' | 'fr' | 'es' | 'pt' | 'de' | 'it' | 'ja' | 'ko' | 'zh' | 'ar';
