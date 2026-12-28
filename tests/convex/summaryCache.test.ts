import { convexTest } from "convex-test";
import { describe, it, expect } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");

process.env.INTERNAL_API_SECRET = "test-secret";
const SECRET = "test-secret";

const OLD = JSON.stringify({ content: "Ancien.", tldr: "Ancien.", rawContent: "raw" });
const NEW = JSON.stringify({ content: "New.", tldr: "New.", rawContent: "raw" });

/**
 * Rows written before v1 carry `format: "adaptive"`. Every reader looks a
 * summary up by video and depth and takes the first row, so a save that
 * matched on the format would add a second row behind the old one: reported as
 * written, never shown.
 */
describe("saving over a row from the old format", () => {
  async function withLegacyRow() {
    const t = convexTest(schema, modules);
    await t.run((ctx) =>
      ctx.db.insert("summaryCache", {
        videoId: "vid", format: "adaptive", depth: "rapide", language: "auto", summary: OLD, cachedAt: 1,
      })
    );
    return t;
  }

  it("setInternal replaces what readers see, without a second row", async () => {
    const t = await withLegacyRow();

    await t.mutation(internal.cache.summaries.setInternal, {
      videoId: "vid", depth: "rapide", language: "auto", summary: NEW,
    });

    const seen = await t.query(internal.cache.summaries.getByVideoIdInternal, {
      videoId: "vid", depth: "rapide",
    });
    expect(seen?.summary).toBe(NEW);
    expect(await t.run((ctx) => ctx.db.query("summaryCache").collect())).toHaveLength(1);
  });

  it("set does the same for the Next.js backend", async () => {
    const t = await withLegacyRow();

    await t.mutation(api.cache.summaries.set, {
      secret: SECRET, videoId: "vid", format: "combined", depth: "rapide", language: "auto", summary: NEW,
    });

    const seen = await t.query(api.cache.summaries.getByVideoId, {
      secret: SECRET, videoId: "vid", depth: "rapide",
    });
    expect(seen?.summary).toBe(NEW);
    expect(await t.run((ctx) => ctx.db.query("summaryCache").collect())).toHaveLength(1);
  });
});
