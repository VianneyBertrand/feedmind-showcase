/**
 * Returns the displayable body of a summary: narrative + bullets, without the
 * trailing TL;DR block.
 *
 * The model emits `narrative \n\n bullets \n---\n TL;DR`. Server-generated
 * summaries are already split by parseSummaryResponse (convex/lib/summarize.ts)
 * into `content` (this body) and `tldr`. Client-generated ones (AdaptiveSummary)
 * only carry `rawContent`, so the split has to happen at render time.
 *
 * The TL;DR is not meant to be shown next to the narrative — it restates it.
 * Its job is standing alone: digest email preview and feed card takeaways
 * (see convex/lib/takeaway.ts).
 *
 * Uses lastIndexOf("---") to mirror parseSummaryResponse exactly, so both
 * paths agree on where the body ends.
 */
export function stripTldr(rawContent: string): string {
  const delimiterIndex = rawContent.lastIndexOf('---');
  if (delimiterIndex === -1) return rawContent.trim();
  return rawContent.slice(0, delimiterIndex).trim();
}
