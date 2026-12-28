import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Tests for convex/lib/summarize.ts — the single owner of the prompt, the
 * model and the parse.
 *
 * These test the module through its interface, which is also what the three
 * transports cross: `buildSummaryRequest` produces the params they all send,
 * `readSummary` turns the answer into the row they all store.
 */

const mockCreate = vi.fn();

vi.mock("@anthropic-ai/sdk", () => {
  return {
    default: class MockAnthropic {
      messages = { create: mockCreate };
      constructor() {}
    },
  };
});

import {
  buildSummaryRequest,
  parseSummaryResponse,
  generateSummary,
  readSummary,
  UnusableSummaryError,
} from "../../convex/lib/summarize";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mockClaudeResponse(text: string) {
  return { stop_reason: "end_turn", content: [{ type: "text" as const, text }] };
}

const SAMPLE_SUMMARY_WITH_TLDR = `This video covers the basics of machine learning.

- **Neural networks mimic brain structure** — They use layers of nodes to process data.
- **Training requires labeled data** — Supervised learning needs examples with correct answers.

---
Machine learning uses neural networks trained on labeled data to make predictions. Understanding the basics helps developers build smarter applications.`;

const SAMPLE_SUMMARY_WITHOUT_TLDR = `This video covers the basics of machine learning.

- **Neural networks mimic brain structure** — They use layers of nodes to process data.`;

// ---------------------------------------------------------------------------
// One request for every transport
// ---------------------------------------------------------------------------

describe("buildSummaryRequest", () => {
  it("builds the same params whatever the transport will do with them", () => {
    // The batch cron, the digest cron and the streaming route all call this
    // with (title, transcript) and send the result verbatim. Nothing about the
    // caller may change the request — that is the whole point of the seam.
    const a = buildSummaryRequest("Learn ML basics", "transcript text");
    const b = buildSummaryRequest("Learn ML basics", "transcript text");

    expect(a).toEqual(b);
  });

  it("pins one model for every transport", () => {
    // A divergence here is invisible in production: both paths write the same
    // cache row, so the model would depend on which one got there first.
    const params = buildSummaryRequest("Title", "transcript");
    expect(params.model).toBe("claude-sonnet-5-6");
  });

  it("carries the title into the prompt so proper nouns can be corrected", () => {
    const params = buildSummaryRequest("Underscore_ : le RISC-V", "transcript");
    expect(params.messages[0].content as string).toContain("Underscore_ : le RISC-V");
  });

  it("emits an empty title slot rather than dropping the block", () => {
    // Callers that have no title (the public on-demand page) must still get a
    // structurally identical prompt — a missing block is a different prompt.
    const withTitle = buildSummaryRequest("T", "transcript");
    const without = buildSummaryRequest("", "transcript");
    expect(without.messages[0].content as string).toContain('Video title: ""');
    expect((without.messages[0].content as string).length).toBeLessThan(
      (withTitle.messages[0].content as string).length + 4
    );
  });

  it("lets the title decide the language, and says so last", () => {
    // YouTube can serve an English caption track for a French video, so
    // "the language of the transcript" is the wrong rule. It comes last because
    // up to 100k characters of transcript sit between the top and the answer.
    const prompt = buildSummaryRequest("Dev à Paris", "an English transcript").messages[0]
      .content as string;
    const rule = prompt.slice(prompt.lastIndexOf("Output language:"));
    expect(rule).toContain('the language of the video title ("Dev à Paris")');
    expect(prompt.indexOf("an English transcript")).toBeLessThan(prompt.indexOf("Output language:"));
    expect(prompt).not.toMatch(/same language as the transcript/i);
  });

  it("shows no French example, since French examples made English videos come out in French", () => {
    const params = buildSummaryRequest("Title", "transcript");
    const prompt = `${params.system as string}\n${params.messages[0].content as string}`;
    expect(prompt).not.toMatch(/[àâçéèêëîïôûù]/i);
    expect(prompt).not.toMatch(/\b(le|les|une|dans|avec|serait)\b/i);
  });

  it("truncates a transcript over 100k chars", () => {
    const params = buildSummaryRequest("Test", "a".repeat(150_000));
    expect((params.messages[0].content as string).length).toBeLessThan(150_000);
  });

  it("asks for the TL;DR block the parser expects", () => {
    // buildSummaryRequest and parseSummaryResponse are two halves of one
    // contract: the prompt requests a `---` delimiter, the parser splits on it.
    expect(buildSummaryRequest("T", "x").messages[0].content as string).toContain("---");
  });
});

// ---------------------------------------------------------------------------
// One parse, one stored shape
// ---------------------------------------------------------------------------

describe("parseSummaryResponse", () => {
  it("splits content from takeaway", () => {
    const parsed = parseSummaryResponse(SAMPLE_SUMMARY_WITH_TLDR);

    expect(parsed.content).toContain("Neural networks mimic brain structure");
    expect(parsed.tldr).toBe(
      "Machine learning uses neural networks trained on labeled data to make predictions. Understanding the basics helps developers build smarter applications."
    );
  });

  it("never leaves the takeaway inside content", () => {
    // This is the assertion that would have caught the duplicated conclusion in
    // the feed dialog: it rendered `rawContent`, where the block is still there.
    const parsed = parseSummaryResponse(SAMPLE_SUMMARY_WITH_TLDR);

    expect(parsed.content).not.toContain("---");
    expect(parsed.content).not.toContain(parsed.tldr);
  });

  it("keeps rawContent byte-identical for later re-derivation", () => {
    // rawContent exists so the delimiter rule can change and be re-applied over
    // the whole cache without paying the API again. It must not be normalised.
    const parsed = parseSummaryResponse(SAMPLE_SUMMARY_WITH_TLDR);
    expect(parsed.rawContent).toBe(SAMPLE_SUMMARY_WITH_TLDR);
  });

  it("handles a response with no delimiter", () => {
    const parsed = parseSummaryResponse(SAMPLE_SUMMARY_WITHOUT_TLDR);

    expect(parsed.content).toBe(SAMPLE_SUMMARY_WITHOUT_TLDR);
    expect(parsed.tldr).toBe("");
  });

  it("strips a plain TL;DR prefix", () => {
    expect(
      parseSummaryResponse("Summary content here.\n\n---\nTL;DR: This is the takeaway.").tldr
    ).toBe("This is the takeaway.");
  });

  it("strips a bold TL;DR prefix", () => {
    expect(
      parseSummaryResponse("Summary content.\n\n---\n**TL;DR:** Bold takeaway here.").tldr
    ).toBe("Bold takeaway here.");
  });

  it("splits on the last delimiter, not the first", () => {
    const raw = "Intro.\n\n---\nMiddle section.\n\n---\nThe real takeaway.";
    const parsed = parseSummaryResponse(raw);

    expect(parsed.tldr).toBe("The real takeaway.");
    expect(parsed.content).toContain("Middle section.");
  });
});

// ---------------------------------------------------------------------------
// From an answer to a summary
// ---------------------------------------------------------------------------

describe("readSummary", () => {
  const answer = (stop_reason: string, ...content: unknown[]) =>
    ({ stop_reason, content }) as unknown as Parameters<typeof readSummary>[0];
  const text = (value: string) => ({ type: "text", text: value });
  const thinking = { type: "thinking", thinking: "", signature: "s" };

  it("reads the text and ignores the thinking", () => {
    const summary = readSummary(answer("end_turn", thinking, text("Body.\n\n---\n"), text("Takeaway.")));
    expect(summary).toMatchObject({ content: "Body.", tldr: "Takeaway." });
  });

  it.each(["max_tokens", "refusal", "model_context_window_exceeded", "a_reason_added_later"])(
    "refuses an answer stopped by %s, however whole it looks",
    (reason) => {
      const read = () => readSummary(answer(reason, thinking, text(SAMPLE_SUMMARY_WITH_TLDR)));
      expect(read).toThrow(UnusableSummaryError);
      expect(read).toThrow(reason);
    }
  );

  it.each([
    ["no text at all", [thinking]],
    ["blank text", [text(" \n")]],
    ["a takeaway alone", [text("---\nTakeaway.")]],
  ])("refuses %s", (_name, content) => {
    expect(() => readSummary(answer("end_turn", ...content))).toThrow(UnusableSummaryError);
  });
});

// ---------------------------------------------------------------------------
// Direct transport
// ---------------------------------------------------------------------------

describe("generateSummary (direct transport)", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });

  it("sends the shared params and returns the parsed shape", async () => {
    mockCreate.mockResolvedValue(mockClaudeResponse(SAMPLE_SUMMARY_WITH_TLDR));

    const parsed = await generateSummary("Learn ML basics", "transcript text");

    expect(mockCreate).toHaveBeenCalledWith(
      buildSummaryRequest("Learn ML basics", "transcript text")
    );
    expect(parsed.content).toContain("Neural networks");
    expect(parsed.tldr).not.toBe("");
    expect(parsed.rawContent).toBe(SAMPLE_SUMMARY_WITH_TLDR);
  });

  it("throws on a cut answer", async () => {
    mockCreate.mockResolvedValue({
      ...mockClaudeResponse(SAMPLE_SUMMARY_WITH_TLDR),
      stop_reason: "max_tokens",
    });
    await expect(generateSummary("Test", "transcript")).rejects.toThrow(UnusableSummaryError);
  });

  it("throws when ANTHROPIC_API_KEY is not set", async () => {
    delete process.env.ANTHROPIC_API_KEY;

    await expect(generateSummary("Test", "transcript")).rejects.toThrow(
      "ANTHROPIC_API_KEY"
    );
  });
});
