/**
 * Builds the text sent to the embedding model for one video.
 *
 * Deliberately NOT extractTakeaway(): that returns a single line (the TL;DR or
 * the first sentence), which would produce a vector built on one sentence per
 * video — too thin for topic search. Here we keep the whole summary body.
 *
 * Pure function — safe to use in queries (no Node dependencies).
 */
export function buildEmbeddableText(input: {
  title: string;
  channelName?: string;
  summaryJson?: string;
}): string {
  const parts: string[] = [input.title, input.channelName ?? ""];

  if (input.summaryJson) {
    try {
      const parsed = JSON.parse(input.summaryJson);
      if (typeof parsed.tldr === "string") parts.push(parsed.tldr);
      const body = parsed.content ?? parsed.rawContent;
      if (typeof body === "string") parts.push(body);
    } catch (err) {
      // Malformed cache entry: title + channel is still a usable vector.
      console.warn(
        "[embeddings] cached summary is not valid JSON, indexing title only:",
        err instanceof Error ? err.message : err
      );
    }
  }

  return parts.map((p) => p.trim()).filter(Boolean).join("\n");
}
