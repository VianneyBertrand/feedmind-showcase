import Anthropic from '@anthropic-ai/sdk';

/**
 * Creates an Anthropic client instance.
 * Reads ANTHROPIC_API_KEY from environment variables.
 * Throws if the key is not set.
 *
 * Summarization itself lives in `convex/lib/summarize.ts`, which owns the
 * prompt, the model and the parse for every transport. This module is only
 * the client factory the Next.js routes share.
 */
export function createAnthropicClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY environment variable is not set.');
  }
  return new Anthropic({ apiKey });
}
