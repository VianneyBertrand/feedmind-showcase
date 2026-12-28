import { query, mutation, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import { ACCOUNT_GONE, requireAuth, getAuthUserId, requireInternalSecret } from "./lib/auth";
import { deleteLoginLinksPage, deleteSignInRecord, hasSignInRecord } from "./lib/signInRecord";

// Get user profile — SELF ONLY. Derives the target from the auth context, so a
// caller can only ever read their own profile (tier / summaryCount / Stripe
// customer id). The `userId` arg is kept for API/type compatibility with the
// client `useQuery` call sites, but a mismatch (or a missing token) returns
// null instead of leaking another user's data.
export const getProfile = query({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const authUserId = await getAuthUserId(ctx);
    if (!authUserId || authUserId !== userId) return null;

    return ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", authUserId))
      .first();
  },
});

// Create user profile on first sign-in. Auth-derived: the userId comes from the
// auth context (never a client arg), and the tier is always forced to "free"
// so a crafted request cannot self-provision a paid tier.
export const createProfile = mutation({
  args: {
    uiLocale: v.optional(v.string()),
  },
  handler: async (ctx, { uiLocale }) => {
    const userId = await requireAuth(ctx);

    // Check if profile already exists
    const existing = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (existing) return existing._id;
    // Otherwise a page still open after a deletion brings the account back.
    if (!(await hasSignInRecord(ctx, userId))) {
      throw new ConvexError(ACCOUNT_GONE);
    }

    const profileId = await ctx.db.insert("userProfiles", {
      userId,
      tier: "free",
      summaryCount: 0,
      summaryLanguage: "auto",
      uiLocale: uiLocale ?? "auto",
      onboardingCompleted: false,
    });

    // Send welcome email (async, non-blocking)
    await ctx.scheduler.runAfter(0, internal.email.sendWelcomeEmail, {
      userId,
    });

    return profileId;
  },
});

// Update user settings (auth from ctx — no userId arg needed)
export const updateSettings = mutation({
  args: {
    uiLocale: v.optional(v.string()),
  },
  handler: async (ctx, settings) => {
    const userId = await requireAuth(ctx);

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (!profile) throw new ConvexError("User profile not found");

    const updates: Record<string, string> = {};
    if (settings.uiLocale !== undefined) updates.uiLocale = settings.uiLocale;

    await ctx.db.patch(profile._id, updates);
  },
});

// Update tier (called server-side by the Stripe webhook and checkout route).
// Trusted-backend only — guarded by the shared internal secret so a browser
// cannot self-grant a paid tier.
export const updateTier = mutation({
  args: {
    userId: v.string(),
    tier: v.union(v.literal("free"), v.literal("pro"), v.literal("premium")),
    stripeCustomerId: v.optional(v.string()),
    stripeSubscriptionId: v.optional(v.string()),
    stripeSubscriptionStatus: v.optional(v.string()),
    secret: v.string(),
  },
  handler: async (ctx, { userId, secret, ...data }) => {
    requireInternalSecret(secret);

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (!profile) throw new Error("User profile not found");

    await ctx.db.patch(profile._id, data);
  },
});

// Complete onboarding
export const completeOnboarding = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireAuth(ctx);

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();

    if (!profile) throw new ConvexError("User profile not found");

    await ctx.db.patch(profile._id, { onboardingCompleted: true });
  },
});

// Internal: get profile (for use from actions)
export const getProfileInternal = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    return ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();
  },
});

// Delete the caller's account: all associated data and the sign-in record, in
// one transaction. Called only by
// DELETE /api/account, which cancels the Stripe subscription first: the secret
// is what stops a browser from deleting the data while the card keeps being
// charged. The user is still taken from the session, never from an argument.
export const deleteAccount = mutation({
  args: { secret: v.string() },
  handler: async (ctx, { secret }) => {
    requireInternalSecret(secret);
    const userId = await requireAuth(ctx);

    // Capture email and locale BEFORE deleting data
    const identity = await ctx.auth.getUserIdentity();
    const email = identity?.email;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .first();
    const uiLocale = profile?.uiLocale ?? "auto";

    // Helper to delete all docs from a table matching by_userId index
    async function deleteAll(table: "userProfiles" | "folders" | "followedCreators" | "creatorTags" | "userFeedStatus" | "digestPreferences" | "digestSentLog") {
      const docs = await ctx.db
        .query(table)
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .collect();
      for (const doc of docs) {
        await ctx.db.delete(doc._id);
      }
    }

    await deleteAll("userFeedStatus");
    await deleteAll("followedCreators");
    await deleteAll("creatorTags");
    // `folders` is inert (the CRUD is gone, nothing creates rows any more) but
    // legacy Inbox rows still exist, so account deletion must still clear them.
    await deleteAll("folders");
    await deleteAll("digestPreferences");
    await deleteAll("digestSentLog");

    // usageTracking uses a different index
    const usageDocs = await ctx.db
      .query("usageTracking")
      .filter((q) => q.eq(q.field("userId"), userId))
      .collect();
    for (const doc of usageDocs) {
      await ctx.db.delete(doc._id);
    }

    await deleteAll("userProfiles");
    await deleteSignInRecord(ctx, userId);

    // Send deletion confirmation email (async, non-blocking)
    if (email) {
      await ctx.scheduler.runAfter(0, internal.email.sendDeletionEmail, {
        email,
        locale: uiLocale,
      });
    }
  },
});

// The end of deleteAccount, one page of login links at a time.
export const deleteLoginLinks = internalMutation({
  args: { email: v.string(), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { email, cursor }) => {
    const next = await deleteLoginLinksPage(ctx, email, cursor);
    if (next !== null) {
      await ctx.scheduler.runAfter(0, internal.users.deleteLoginLinks, { email, cursor: next });
    }
  },
});

// Get profile by Stripe customer ID (for webhook processing). Trusted-backend
// only — guarded by the shared internal secret so it cannot be used to
// enumerate profiles / Stripe customer ids from the browser.
export const getByStripeCustomerId = query({
  args: { stripeCustomerId: v.string(), secret: v.string() },
  handler: async (ctx, { stripeCustomerId, secret }) => {
    requireInternalSecret(secret);

    return ctx.db
      .query("userProfiles")
      .withIndex("by_stripeCustomerId", (q) =>
        q.eq("stripeCustomerId", stripeCustomerId)
      )
      .first();
  },
});
