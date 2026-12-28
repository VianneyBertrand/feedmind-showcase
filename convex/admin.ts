import { internalMutation } from "./_generated/server";
import { v } from "convex/values";

/**
 * Admin : détache le contenu d'un utilisateur (créateurs suivis, statuts de
 * feed, résumés sauvegardés, préférences digest) sans supprimer le compte.
 * Usage cleanup de comptes de test :
 *   npx convex run admin:detachUser '{"userId":"..."}' [--prod]
 */
export const detachUser = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const deleted = { creators: 0, feedStatuses: 0, digestPrefs: 0 };

    const creators = await ctx.db
      .query("followedCreators")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    for (const c of creators) {
      await ctx.db.delete(c._id);
      deleted.creators++;
    }

    const statuses = await ctx.db
      .query("userFeedStatus")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    for (const s of statuses) {
      await ctx.db.delete(s._id);
      deleted.feedStatuses++;
    }

    const prefs = await ctx.db
      .query("digestPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect();
    for (const p of prefs) {
      await ctx.db.delete(p._id);
      deleted.digestPrefs++;
    }

    return deleted;
  },
});
