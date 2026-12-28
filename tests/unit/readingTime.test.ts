import { describe, it, expect } from "vitest";
import {
  parseIsoDuration,
  readingMinutes,
  summaryReadingMinutes,
} from "../../convex/lib/readingTime";
import { hasSpeech } from "../../convex/lib/transcript";
import { extractTakeaway } from "../../convex/lib/takeaway";

describe("readingMinutes", () => {
  it("rounds to whole minutes at 230 words per minute", () => {
    expect(readingMinutes("mot ".repeat(460))).toBe(2);
    expect(readingMinutes("mot ".repeat(502))).toBe(2);
    expect(readingMinutes("mot ".repeat(673))).toBe(3);
  });

  it("never announces zero minutes, and does not count markdown signs", () => {
    expect(readingMinutes("court")).toBe(1);
    expect(readingMinutes("- — ** ".repeat(400) + "mot")).toBe(1);
  });

  it("is null when the row holds nothing to read", () => {
    expect(summaryReadingMinutes(JSON.stringify({ content: "  " }))).toBeNull();
    expect(summaryReadingMinutes("not json")).toBeNull();
  });
});

describe("parseIsoDuration", () => {
  it.each([
    ["PT33M9S", 1989],
    ["PT1H2M3S", 3723],
    ["PT45S", 45],
    ["P1DT1H", 90000],
  ])("reads %s", (iso, seconds) => expect(parseIsoDuration(iso)).toBe(seconds));

  it("does not turn a running live stream into a zero-second video", () => {
    expect(parseIsoDuration("P0D")).toBeNull();
    expect(parseIsoDuration("")).toBeNull();
  });
});

describe("hasSpeech", () => {
  it("refuses captions made only of sound tags", () => {
    expect(hasSpeech("[music] [Musique] ♪ [applause]")).toBe(false);
    expect(hasSpeech("")).toBe(false);
  });
  it("accepts a single spoken word", () => {
    expect(hasSpeech("[music] bonjour")).toBe(true);
  });
});

describe("extractTakeaway — markdown", () => {
  it("shows neither bold nor italic signs", () => {
    expect(extractTakeaway(JSON.stringify({ tldr: "Issus de *Life 3.0*, **douze** futurs, 2 * 3." })))
      .toBe("Issus de Life 3.0, douze futurs, 2 * 3.");
  });
});
