import { describe, it, expect } from "vitest";
import { extractTakeaway } from "../../convex/lib/takeaway";

describe("extractTakeaway", () => {
  it("extracts tldr field from server-side format", () => {
    const json = JSON.stringify({
      tldr: "This video explains quantum computing basics.",
      content: "Some long content...",
      rawContent: "Some raw content...",
    });
    expect(extractTakeaway(json)).toBe(
      "This video explains quantum computing basics."
    );
  });

  it("strips TL;DR prefix from tldr field", () => {
    const json = JSON.stringify({
      tldr: "TL;DR: This video explains quantum computing.",
    });
    expect(extractTakeaway(json)).toBe(
      "This video explains quantum computing."
    );
  });

  it("strips bold TL;DR prefix", () => {
    const json = JSON.stringify({
      tldr: "**TL;DR:** Bold prefix here.",
    });
    expect(extractTakeaway(json)).toBe("Bold prefix here.");
  });

  it("falls back to first content line when tldr is empty", () => {
    const json = JSON.stringify({
      tldr: "",
      content: "First line of content.\nSecond line.",
    });
    expect(extractTakeaway(json)).toBe("First line of content.");
  });

  it("falls back to rawContent when content is missing", () => {
    const json = JSON.stringify({
      rawContent: "Raw first line.\nRaw second line.",
    });
    expect(extractTakeaway(json)).toBe("Raw first line.");
  });

  it("skips markdown headers in fallback", () => {
    const json = JSON.stringify({
      content: "# Header\n---\nActual content here.",
    });
    expect(extractTakeaway(json)).toBe("Actual content here.");
  });

  it("skips horizontal rules in fallback", () => {
    const json = JSON.stringify({
      content: "---\n# Title\nReal content.",
    });
    expect(extractTakeaway(json)).toBe("Real content.");
  });

  it("returns empty string for invalid JSON", () => {
    expect(extractTakeaway("not json")).toBe("");
  });

  it("returns empty string for empty object", () => {
    expect(extractTakeaway("{}")).toBe("");
  });

  it("returns empty string when tldr is whitespace only", () => {
    const json = JSON.stringify({ tldr: "   " });
    expect(extractTakeaway(json)).toBe("");
  });

  it("returns empty string when content has only headers", () => {
    const json = JSON.stringify({
      content: "# Header 1\n## Header 2\n---",
    });
    expect(extractTakeaway(json)).toBe("");
  });

  it("handles adaptive summary format with tldr", () => {
    const json = JSON.stringify({
      type: "tutorial",
      tldr: "A step-by-step guide to setting up Docker.",
      steps: ["Step 1", "Step 2"],
    });
    expect(extractTakeaway(json)).toBe(
      "A step-by-step guide to setting up Docker."
    );
  });
});
