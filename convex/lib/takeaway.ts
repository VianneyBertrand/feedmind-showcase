/** A takeaway is shown as plain text, on tiles and in the email: no markdown. */
function plain(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/(^|[\s('’"«])\*(\S(?:[^*]*\S)?)\*/g, "$1$2")
    .trim();
}

/**
 * Extracts a takeaway string from any cached summary JSON.
 * Works with both server-side format ({ tldr, content, rawContent })
 * and client-side AdaptiveSummary format (type-specific fields + tldr).
 * Falls back to extracting the first sentence from rawContent/content.
 *
 * Pure function — safe to use in queries (no Node dependencies).
 */
export function extractTakeaway(summaryJson: string): string {
  try {
    const parsed = JSON.parse(summaryJson);

    // 1. Try tldr field (both formats have it)
    if (parsed.tldr && typeof parsed.tldr === "string" && parsed.tldr.trim()) {
      return plain(parsed.tldr.trim().replace(/^\*{0,2}TL;DR:?\*{0,2}\s*/i, ""));
    }

    // 2. Fallback: extract first sentence from content or rawContent
    const text = parsed.content ?? parsed.rawContent ?? "";
    if (typeof text === "string" && text.trim()) {
      // Take the first non-empty line that isn't a markdown header
      const lines = text
        .split("\n")
        .map((l: string) => l.trim())
        .filter((l: string) => l && !l.startsWith("#") && !l.startsWith("---"));
      if (lines.length > 0) {
        return plain(lines[0]);
      }
    }

    return "";
  } catch (err) {
    // A malformed cache row has no takeaway; the digest drops videos without
    // one, which is the intended outcome. Logged so a corrupt row is findable.
    console.warn(
      "[takeaway] cached summary is not valid JSON:",
      err instanceof Error ? err.message : err
    );
    return "";
  }
}
