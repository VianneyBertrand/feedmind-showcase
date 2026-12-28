import { describe, it, expect } from "vitest";
import { dayTotals, daysAgo, formatMinutes, formatVideoLength, groupByDay } from "@/lib/feed/time";
import type { FeedVideo } from "@/hooks/useFeed";

const video = (id: string, over: Partial<FeedVideo>) => ({ id, video_id: id, ...over }) as FeedVideo;
const at = (...a: [number, number, number, number, number]) => new Date(...a).toISOString();

describe("groupByDay", () => {
  it("cuts at midnight, not every 24 hours", () => {
    const days = groupByDay([
      video("a", { published_at: at(2026, 11, 22, 0, 10) }),
      video("b", { published_at: at(2026, 11, 21, 23, 50) }),
      video("c", { published_at: at(2026, 11, 21, 8, 0) }),
      video("d", { published_at: null }),
    ]);
    expect(days.map((d) => d.videos.map((v) => v.id))).toEqual([["a"], ["b", "c"], ["d"]]);
  });

  it("counts calendar days", () => {
    const now = new Date(2026, 11, 22, 9, 0);
    expect(daysAgo(new Date(2026, 11, 21, 23, 0), now)).toBe(1);
    expect(daysAgo(new Date(2026, 11, 22, 0, 5), now)).toBe(0);
  });
});

describe("day totals", () => {
  const known = [
    video("a", { reading_minutes: 2, duration_seconds: 2007 }),
    video("b", { reading_minutes: 2, duration_seconds: 1119 }),
    video("c", { reading_minutes: 3, duration_seconds: 2706 }),
  ];

  it("adds up the minutes shown on the tiles: 33 + 19 + 45", () => {
    expect(dayTotals(known)).toEqual({ reading: 7, video: 97 });
    expect(formatMinutes(97, "fr")).toBe("1\u00a0h\u00a037");
    expect(formatMinutes(97, "en")).toBe("1h\u00a037m");
  });

  it("gives no video total when one length is missing", () => {
    expect(dayTotals([...known, video("d", { reading_minutes: 1, duration_seconds: null })])).toEqual({
      reading: 8,
      video: null,
    });
  });

  it("shows shorts in seconds", () => {
    expect(formatVideoLength(45, "fr")).toBe("45\u00a0s");
  });
});
