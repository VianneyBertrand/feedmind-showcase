import { describe, it, expect } from "vitest";
import {
  DEMO_CHANNEL_IDS,
  DEMO_CREATORS_FR,
  DEMO_CREATORS_EN,
  getDemoCreatorSeeds,
} from "../../convex/lib/demoChannels";
import { getDemoContentCreators } from "../../src/lib/demo/content";

describe("demoChannels", () => {
  it("has no duplicate channel IDs", () => {
    expect(new Set(DEMO_CHANNEL_IDS).size).toBe(DEMO_CHANNEL_IDS.length);
  });

  it.each(["fr", "en"] as const)("suggests creators of the demo, with the same name and picture (%s)", (lang) => {
    const demo = getDemoContentCreators(lang);
    for (const c of getDemoCreatorSeeds(lang)) {
      expect(demo).toContainEqual({
        channel_id: c.channelId,
        channel_name: c.channelName,
        channel_thumbnail: c.channelThumbnail,
      });
    }
  });

  it("seeds tags that exist in the guest tag set", () => {
    // migrateGuest seeds these tags for brand-new users.
    const guestTagNames = new Set(["Tech", "News", "Entertainment"]);
    for (const c of [...DEMO_CREATORS_FR, ...DEMO_CREATORS_EN]) {
      expect(guestTagNames.has(c.tag)).toBe(true);
    }
  });

  it("getDemoCreatorSeeds returns the locale-specific list", () => {
    expect(getDemoCreatorSeeds("fr")).toBe(DEMO_CREATORS_FR);
    expect(getDemoCreatorSeeds("en")).toBe(DEMO_CREATORS_EN);
  });
});
