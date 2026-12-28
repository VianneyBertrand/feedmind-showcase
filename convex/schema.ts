import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // =========================================================================
  // Application user profile (extends Better Auth user)
  // Better Auth tables (user, session, account, verification) are managed
  // by the @convex-dev/better-auth component automatically.
  // =========================================================================
  userProfiles: defineTable({
    userId: v.string(),
    tier: v.union(
      v.literal("free"),
      v.literal("pro"),
      v.literal("premium")
    ),
    summaryCount: v.number(),
    // Legacy: v1 summarises in the video's own language; this field is no longer
    // read or user-editable. Kept ("auto" for all rows) to keep existing
    // documents schema-valid — safe to drop in a later data migration.
    summaryLanguage: v.string(),
    uiLocale: v.string(), // 'auto' | 'en' | 'fr'
    onboardingCompleted: v.optional(v.boolean()),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.optional(v.string()),
    stripeSubscriptionStatus: v.optional(v.string()),
  })
    .index("by_userId", ["userId"])
    .index("by_stripeCustomerId", ["stripeCustomerId"]),

  // =========================================================================
  // Folders
  // =========================================================================
  // Inert: the folders CRUD was never wired to any UI and has been removed.
  // The table stays declared only so the legacy "Inbox" rows created at sign-up
  // still validate; nothing writes it any more. Drop it once those are cleared.
  folders: defineTable({
    userId: v.string(),
    name: v.string(),
    icon: v.string(),
    position: v.number(),
    isSystem: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_position", ["userId", "position"]),

  // =========================================================================
  // Expanded Sections — inert. The Develop feature is gone; the table stays
  // declared only so its existing rows still validate at deploy time.
  // =========================================================================
  expandedSections: defineTable({
    videoId: v.string(),
    sectionId: v.string(),
    action: v.string(),
    content: v.string(),
    sources: v.optional(v.any()),
  }).index("by_videoId_sectionId_action", ["videoId", "sectionId", "action"]),

  // =========================================================================
  // Feed: Followed Creators
  // =========================================================================
  followedCreators: defineTable({
    userId: v.string(),
    channelId: v.string(),
    channelName: v.string(),
    channelThumbnail: v.optional(v.string()),
    tagId: v.optional(v.id("creatorTags")),
    isPopular: v.boolean(),
    subscriberCount: v.optional(v.number()),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_channelId", ["userId", "channelId"])
    .index("by_channelId", ["channelId"]),

  // =========================================================================
  // Feed: Creator Tags
  // =========================================================================
  creatorTags: defineTable({
    userId: v.string(),
    name: v.string(),
    position: v.number(),
    digestIncluded: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_position", ["userId", "position"]),

  // =========================================================================
  // Feed: Videos (from RSS)
  // =========================================================================
  videos: defineTable({
    channelId: v.string(),
    videoId: v.string(),
    title: v.string(),
    publishedAt: v.optional(v.string()),
    thumbnailUrl: v.optional(v.string()),
    type: v.optional(v.string()),
    /** Absent until YouTube gives one: live streams have no length yet. */
    durationSeconds: v.optional(v.number()),
    summarizeStatus: v.optional(v.string()), // "pending" | "done" | "failed"
    summarizeError: v.optional(v.string()),
    summarizeAttempts: v.optional(v.number()),
  })
    .index("by_channelId", ["channelId"])
    .index("by_videoId", ["videoId"])
    .index("by_channelId_publishedAt", ["channelId", "publishedAt"])
    .index("by_publishedAt", ["publishedAt"])
    .index("by_summarizeStatus", ["summarizeStatus"])
    .index("by_channelId_summarizeStatus", ["channelId", "summarizeStatus"]),

  // =========================================================================
  // Feed: last look for new videos, one row per channel (cron/fetchVideos.ts)
  // =========================================================================
  channelChecks: defineTable({
    channelId: v.string(),
    checkedAt: v.number(), // Unix timestamp ms
    /** Absent until a first read works. */
    lastSuccessAt: v.optional(v.number()),
    /** Last call to YouTube's API for this channel, whatever it answered. */
    lastBackupAt: v.optional(v.number()),
    /** Which source answered. Absent when neither did: see `error`. */
    source: v.optional(v.union(v.literal("rss"), v.literal("api"))),
    error: v.optional(v.string()),
  }).index("by_channelId", ["channelId"]),

  // =========================================================================
  // Embeddings for semantic feed search. One row per video.
  // dimensions MUST match VOYAGE_DIMENSIONS in convex/lib/voyage.ts.
  // =========================================================================
  videoEmbeddings: defineTable({
    videoId: v.string(),
    channelId: v.string(),
    embedding: v.array(v.float64()),
    source: v.string(), // "title" | "summary"
    embeddedAt: v.number(),
  })
    .index("by_videoId", ["videoId"])
    .index("by_source", ["source"])
    .vectorIndex("by_embedding", {
      vectorField: "embedding",
      dimensions: 512,
      filterFields: ["channelId"],
    }),

  // =========================================================================
  // Feed: User Feed Status
  // =========================================================================
  userFeedStatus: defineTable({
    userId: v.string(),
    videoId: v.string(),
    status: v.string(), // 'new' | 'later' | 'ignored' | 'summarized'
    isFavorite: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_videoId", ["userId", "videoId"]),

  // =========================================================================
  // Cache: Transcripts (30-day TTL, cleaned by cron)
  // =========================================================================
  transcriptCache: defineTable({
    videoId: v.string(),
    transcript: v.string(), // JSON stringified
    language: v.optional(v.string()),
    cachedAt: v.number(), // Unix timestamp ms
    expiresAt: v.number(), // Unix timestamp ms
  })
    .index("by_videoId", ["videoId"])
    .index("by_expiresAt", ["expiresAt"]),

  // =========================================================================
  // Cache: Summaries (30-day TTL, cleaned by cron)
  // =========================================================================
  summaryCache: defineTable({
    videoId: v.string(),
    format: v.string(),
    depth: v.string(),
    language: v.string(),
    summary: v.string(), // JSON stringified
    // Legacy: written by the removed heuristic type detection, read by nothing.
    // Kept optional so pre-existing rows still validate; never write it again.
    videoType: v.optional(v.string()),
    cachedAt: v.number(),
    // Summaries no longer expire — see the note in convex/cache/summaries.ts.
    // Optional so the rows written before that still validate; never written
    // again, and no longer read.
    expiresAt: v.optional(v.number()),
  })
    .index("by_videoId_format_depth_language", [
      "videoId",
      "format",
      "depth",
      "language",
    ])
    .index("by_videoId_depth", ["videoId", "depth"]),

  // =========================================================================
  // Cache: Search (YouTube channel search)
  // =========================================================================
  searchCache: defineTable({
    query: v.string(),
    results: v.any(), // JSON blob
    expiresAt: v.number(),
  })
    .index("by_query", ["query"])
    .index("by_expiresAt", ["expiresAt"]),

  // =========================================================================
  // Cache: Thumbnail Colors
  // =========================================================================
  thumbnailColorCache: defineTable({
    videoId: v.string(),
    hex: v.string(),
    cachedAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_videoId", ["videoId"])
    .index("by_expiresAt", ["expiresAt"]),

  // =========================================================================
  // Usage Tracking
  // =========================================================================
  usageTracking: defineTable({
    userId: v.string(),
    action: v.string(),
    date: v.string(), // YYYY-MM-DD
    count: v.number(),
  }).index("by_userId_action_date", ["userId", "action", "date"]),

  // =========================================================================
  // Digest: Preferences
  // =========================================================================
  digestPreferences: defineTable({
    userId: v.string(),
    enabled: v.boolean(),
    sendHour: v.number(),
    timezone: v.string(),
    digestIncludeUntagged: v.boolean(),
  })
    .index("by_userId", ["userId"])
    .index("by_enabled", ["enabled"]),

  // =========================================================================
  // Digest: Sent Log (anti-duplicate)
  // =========================================================================
  digestSentLog: defineTable({
    userId: v.string(),
    sentAt: v.number(), // Unix timestamp ms
    videoCount: v.number(),
    videoIds: v.array(v.string()),
  })
    .index("by_userId", ["userId"])
    .index("by_userId_sentAt", ["userId", "sentAt"]),
});
