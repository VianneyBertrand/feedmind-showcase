/**
 * AI summarization — the single owner of the prompt, the model and the parse.
 *
 * Three transports consume this module, all from the same `params`:
 * - autoSummarize cron: Batch API (-50%), results handled by pollSummarizeBatch
 * - dailyDigest cron: direct call, for videos the batch hasn't covered yet
 * - /api/summarize (Next.js): streams `params` for a live click
 *
 * The Next.js route imports this file rather than the reverse: the Convex
 * runtime is the more constrained of the two (no `@/` alias, deploy-time
 * typecheck), so a module that satisfies it satisfies both. Keep it free of
 * imports from src/.
 */

import Anthropic from "@anthropic-ai/sdk";

const MODEL = "claude-sonnet-5-6"; // batch -50% via autoSummarize
/**
 * Room for the thinking, which this model always does and which counts here,
 * plus the summary itself (under 2,000 tokens). A ceiling, not a target: only
 * the tokens written are billed. Above about 21,000 the SDK refuses a request
 * that does not stream.
 */
const MAX_TOKENS = 16_000;
const MAX_TRANSCRIPT_CHARS = 100_000;

// ---------------------------------------------------------------------------
// Prompt
// ---------------------------------------------------------------------------

const SYSTEM_PROMPT =
  "You are an expert video summarizer specializing in adaptive, format-aware summaries. You produce clear, accurate, and well-structured summaries tailored to the specific type of video content. Follow the requested section structure precisely. Use markdown headers (## and ###) as delimiters. Do not add information that is not present in the transcript. You restitute the creator's thinking faithfully and neutrally: you never comment on it, judge it, label it, or contextualize it, whatever its nature. A summary that adds your own verdict is a failed summary.";

/** Absolute neutrality rules. */
const NEUTRALITY_RULES = `Neutrality (absolute — overrides every other instinct):
- You restitute the author's thinking. You never comment on it, judge it, label it, or contextualize it.
- Report what is SAID, never what the content IS. No characterizing the author or his discourse, no evaluating his reasoning, no consequences or warnings he did not state himself, no disclaimer.
- Attribution is the only allowed distance: claims are reported as the author's, never asserted as facts in your own voice.
- This holds for ALL content, whatever its nature. A faithful, attributed restitution IS the neutral output.`;

const TLDR_SUFFIX =
  "\n\n---\nTL;DR: After the main summary above, provide a concise takeaway (2-3 sentences, 40-50 words) below the --- delimiter. State the speaker's central conclusion and the reasoning that leads to it, staying inside their own logic. Do NOT explain why the topic matters, do NOT comment on or characterize the content, do NOT add context the speaker did not give. Do NOT prefix with \"TL;DR:\".";

/**
 * The output language, stated once and last, after the transcript.
 *
 * The title decides, not the transcript: YouTube can serve an English
 * caption track for a French video, so "the language of the transcript" is the
 * wrong rule there. Keep the examples above in
 * English: when they were in French, 10 of 23 English videos came out partly
 * or entirely in French (measured in production, 2026-12-20).
 */
function languageRule(title: string): string {
  return `\n\nOutput language: write the narrative, every bullet point and the takeaway in the language of the video title ("${title}"), from the first word to the last. If the title is empty or its language is unclear, use the language of the transcript.`;
}

function buildCombinedPrompt(title: string, transcript: string): string {
  return `${NEUTRALITY_RULES}

Video title: "${title}"
The transcript is auto-generated and may mishear proper nouns (products, brands, people). Trust the video title for their spelling and correct the transcript's variants accordingly.

Write a short narrative summary (max 50 words) covering the main themes, in the speaker's own logic — describe what he says, never what the content is.

Then list 5-15 key takeaways as bullet points in chronological order (order of appearance in the video).

Rules:
- Do NOT add any header or title before the narrative or the bullet points
- Do NOT add a horizontal rule (---) or separator between sections
- Start directly with the narrative text, then a blank line, then the bullet points
- Each bullet = "- **claim** — evidence."
  BOLD (max ~25 words) = a complete assertion with a conjugated verb, written like a news headline. The reader must understand the point from the bold alone, without reading the rest. Never use a topic label, chapter title, or vague noun phrase.
  DESCRIPTION (after —) = 1-2 sentences with concrete evidence, examples, or data taken FROM THE TRANSCRIPT. Must add NEW information, not rephrase the bold, and never your own commentary.
  BAD: "- **The financial cost of energy** — Bills are said to have doubled as prices went up." (topic label, not an assertion)
  BAD: "- **Artificial intelligence and its impact on modern society over the coming decades according to experts in the field** — ..." (too long, vague, not a news headline)
  BAD: "- **Chapter 3: Climate issues** — ..." (chapter title, not an assertion)
  BAD: "- **Remote work destroys team cohesion** — This unsupported claim reflects a reactionary view of work." (labels and evaluates instead of reporting — say what the author says, nothing else)
  GOOD: "- **Energy costs have doubled in two years** — The creator cites his monthly bill going from 90 to 190 euros with the same equipment."
  GOOD: "- **Time may be an emergent phenomenon** — Quantum entanglement and observation would create the illusion of time, rather than time being a fundamental property of the universe."
  GOOD: "- **Social networks amplify cognitive biases** — The recommendation algorithm favors content that confirms our beliefs, creating sealed information bubbles."

Transcript:
${transcript}`;
}

// ---------------------------------------------------------------------------
// Interface
// ---------------------------------------------------------------------------

/**
 * A parsed summary, exactly as stored in `summaryCache.summary`.
 *
 * Render surfaces read `content` and `tldr` and never parse again.
 * `rawContent` is provenance only: it lets the delimiter rule change later and
 * be re-derived over the whole cache without paying the API a second time.
 * Nothing that renders should read it — that is what put the TL;DR on screen
 * twice when `useSummarize` preferred it over `content`.
 */
export interface ParsedSummary {
  /** Narrative + bullets, TL;DR block stripped. */
  content: string;
  /** The takeaway below the delimiter, "TL;DR:" prefix removed. */
  tldr: string;
  /** The model's untouched output. Stored, never rendered. */
  rawContent: string;
}

/** The request that every transport sends, verbatim. */
export type SummaryParams = Anthropic.MessageCreateParamsNonStreaming;

/**
 * Builds the Messages API request for a video transcript.
 *
 * The returned params drive all three transports unchanged: the Batch API
 * entry, the direct call, and `client.messages.stream()` in the Next.js route.
 */
export function buildSummaryRequest(
  title: string,
  transcriptText: string,
): SummaryParams {
  const text = transcriptText.length > MAX_TRANSCRIPT_CHARS
    ? transcriptText.slice(0, MAX_TRANSCRIPT_CHARS)
    : transcriptText;

  return {
    model: MODEL,
    max_tokens: MAX_TOKENS,
    // The lowest level of thinking. Unset, it would be "medium".
    output_config: { effort: "low" },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildCombinedPrompt(title, text) + TLDR_SUFFIX + languageRule(title) }],
  };
}

/** Splits the model's output into the renderable content and the takeaway. */
export function parseSummaryResponse(rawContent: string): ParsedSummary {
  const delimiterIndex = rawContent.lastIndexOf("---");

  if (delimiterIndex === -1) {
    return { content: rawContent.trim(), tldr: "", rawContent };
  }

  return {
    content: rawContent.slice(0, delimiterIndex).trim(),
    tldr: rawContent
      .slice(delimiterIndex + 3)
      .trim()
      .replace(/^\*{0,2}TL;DR:?\*{0,2}\s*/i, "")
      .trim(),
    rawContent,
  };
}

/** Concatenates the text blocks of a Messages API response. */
function textOf(content: Anthropic.ContentBlock[]): string {
  return content
    .filter((block): block is Anthropic.TextBlock => block.type === "text")
    .map((block) => block.text)
    .join("");
}

/** The model answered, but not with a whole summary. Paid for, never stored. */
export class UnusableSummaryError extends Error {
  override name = "UnusableSummaryError";
}

/**
 * The only way from a model answer to a summary, for the three transports.
 *
 * Throws unless the model finished by itself: an answer cut by `max_tokens` or
 * stopped by a refusal is still a success for the API, and stored summaries
 * never expire, so half a summary would stay for good.
 */
export function readSummary(
  message: Pick<Anthropic.Message, "content" | "stop_reason">,
): ParsedSummary {
  if (message.stop_reason !== "end_turn") {
    throw new UnusableSummaryError(`Summary not finished: ${message.stop_reason}`);
  }
  const summary = parseSummaryResponse(textOf(message.content));
  if (!summary.content) throw new UnusableSummaryError("Summary empty");
  return summary;
}

/**
 * Direct (non-batch, non-streaming) transport. Used by the digest cron for
 * videos the batch hasn't covered by send time.
 */
export async function generateSummary(
  title: string,
  transcriptText: string,
): Promise<ParsedSummary> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error("ANTHROPIC_API_KEY not configured in Convex environment.");
  }

  const client = new Anthropic({ apiKey });
  const response = await client.messages.create(buildSummaryRequest(title, transcriptText));

  return readSummary(response);
}
