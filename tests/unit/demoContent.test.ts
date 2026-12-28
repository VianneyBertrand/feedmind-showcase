import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDemoContentCreators, getDemoFeed } from "@/lib/demo/content";
import { daysAgo } from "@/lib/feed/time";
import { outlineOf } from "@/lib/summary/outline";

/** The demo is frozen content: these are the promises the page makes about it. */
describe.each(["fr", "en"] as const)("demo content (%s)", (locale) => {
  const creators = getDemoContentCreators(locale);

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows the same creators in the sidebar and in the feed", () => {
    const inFeed = new Set(getDemoFeed(locale).videos.map((v) => v.channel_id));
    expect(new Set(creators.map((c) => c.channel_id))).toEqual(inFeed);
    expect(inFeed.size).toBe(creators.length);
  });

  // Just after midnight is when "4 h ago" would slip into yesterday.
  it.each(["2027-03-02T00:05:00", "2027-03-02T14:00:00", "2027-01-01T23:55:00"])(
    "only has videos of today and yesterday, latest first, at %s",
    (now) => {
      vi.setSystemTime(new Date(now));
      const dates = getDemoFeed(locale).videos.map((v) => new Date(v.published_at!));
      expect(dates.map((d) => daysAgo(d))).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
      expect(dates.map(Number)).toEqual(dates.map(Number).sort((a, b) => b - a));
    }
  );

  it("has a complete summary for every video", () => {
    const { videos, summaries } = getDemoFeed(locale);
    for (const v of videos) {
      const { content, tldr } = summaries[v.video_id];
      expect(outlineOf(content).points.length, v.title).toBeGreaterThanOrEqual(5);
      expect(tldr).toBe(v.takeaway);
      expect(v.duration_seconds! / 60).toBeGreaterThan(v.reading_minutes!);
    }
  });
});
