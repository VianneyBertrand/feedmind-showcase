import { describe, it, expect } from "vitest";
import { rankResults } from "../../convex/lib/rankResults";

const v = (videoId: string, title: string, publishedAt?: string) => ({
  videoId, title, publishedAt,
});

describe("rankResults", () => {
  it("puts exact title matches before vector-only results", () => {
    const videos = [v("a", "Deep dive on caching"), v("b", "Bun in 100 seconds")];
    const scores = new Map([["a", 0.9]]);
    expect(rankResults(videos, scores, "bun").map((r) => r.videoId)).toEqual(["b", "a"]);
  });

  it("matches titles case-insensitively", () => {
    const videos = [v("a", "BUN in 100 seconds")];
    expect(rankResults(videos, new Map(), "bun").map((r) => r.videoId)).toEqual(["a"]);
  });

  it("sorts vector results by descending score", () => {
    const videos = [v("a", "One"), v("b", "Two"), v("c", "Three")];
    const scores = new Map([["a", 0.3], ["b", 0.9], ["c", 0.6]]);
    expect(rankResults(videos, scores, "zzz").map((r) => r.videoId)).toEqual(["b", "c", "a"]);
  });

  it("sorts title matches by descending publish date", () => {
    const videos = [
      v("old", "Bun basics", "2024-01-01T00:00:00Z"),
      v("new", "Bun advanced", "2026-01-01T00:00:00Z"),
    ];
    expect(rankResults(videos, new Map(), "bun").map((r) => r.videoId)).toEqual(["new", "old"]);
  });

  it("does not duplicate a video matched both by title and by vector", () => {
    const videos = [v("a", "Bun in 100 seconds")];
    const ranked = rankResults(videos, new Map([["a", 0.9]]), "bun");
    expect(ranked).toHaveLength(1);
    expect(ranked[0].videoId).toBe("a");
  });

  it("drops videos matched by neither title nor vector", () => {
    const videos = [v("a", "Unrelated"), v("b", "Bun")];
    expect(rankResults(videos, new Map(), "bun").map((r) => r.videoId)).toEqual(["b"]);
  });

  it("returns an empty array for an empty input", () => {
    expect(rankResults([], new Map(), "bun")).toEqual([]);
  });
});
