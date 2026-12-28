import { describe, it, expect } from "vitest";
import { buildEmbeddableText } from "../../convex/lib/embeddableText";

describe("buildEmbeddableText", () => {
  it("combines title, channel, tldr and content (server format)", () => {
    const summaryJson = JSON.stringify({
      tldr: "Bun is a fast JS runtime.",
      content: "Bun replaces Node, npm and Jest in one binary.",
    });
    const result = buildEmbeddableText({
      title: "Bun in 100 seconds",
      channelName: "Fireship",
      summaryJson,
    });
    expect(result).toContain("Bun in 100 seconds");
    expect(result).toContain("Fireship");
    expect(result).toContain("Bun is a fast JS runtime.");
    expect(result).toContain("Bun replaces Node, npm and Jest in one binary.");
  });

  it("uses rawContent when content is absent (client format)", () => {
    const summaryJson = JSON.stringify({
      tldr: "Rate limiting explained.",
      rawContent: "Token bucket versus leaky bucket algorithms.",
    });
    const result = buildEmbeddableText({ title: "T", summaryJson });
    expect(result).toContain("Token bucket versus leaky bucket algorithms.");
  });

  it("falls back to title alone when no summary is provided", () => {
    expect(buildEmbeddableText({ title: "Solo title" })).toBe("Solo title");
  });

  it("falls back to title and channel when JSON is malformed", () => {
    const result = buildEmbeddableText({
      title: "Solo title",
      channelName: "Chan",
      summaryJson: "not json at all",
    });
    expect(result).toBe("Solo title\nChan");
  });

  it("does not emit blank lines when fields are empty", () => {
    const summaryJson = JSON.stringify({ tldr: "", content: "Body." });
    const result = buildEmbeddableText({ title: "T", channelName: "", summaryJson });
    expect(result).not.toMatch(/\n\s*\n/);
  });

  it("returns an empty string when everything is empty", () => {
    expect(buildEmbeddableText({ title: "" })).toBe("");
  });
});
