"use node";

import { internalAction } from "../_generated/server";
import { internal } from "../_generated/api";
import { render } from "@react-email/render";
import { DigestEmail } from "../../emails/digest";
import type { DigestVideo } from "../../emails/digest";
import { resolveLocale } from "../../emails/i18n";
import { t } from "../../emails/i18n";
import { generateSummary, UnusableSummaryError } from "../lib/summarize";
import { extractTakeaway } from "../lib/takeaway";
import { fetchTranscript } from "../lib/transcript";
import { formatMinutes } from "../lib/readingTime";
import { generateUnsubscribeToken, generateSummaryToken } from "../lib/signedToken";
import { skipCron } from "../lib/cronGuard";

const MAX_DIGEST_VIDEOS = 5;
const MAX_ATTEMPTS = 3; // same as cron/retrySummarize
const TWENTY_HOURS_MS = 20 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

/**
 * Daily digest cron — runs every hour.
 * For each user with digest enabled, checks if it's their send_hour
 * in their timezone, then sends an email with new videos.
 *
 * Pattern: internalAction (external HTTP calls to Resend)
 * → calls internalQuery for preferences, creators, videos
 * → sends email via Resend API
 * → calls internalMutation to log sent digest
 */
export const run = internalAction({
  handler: async (ctx) => {
    // Two gates, deliberately. CRONS_ENABLED silences a whole deployment;
    // DIGEST_ENABLED is narrower, so a deployment can run the feed crons while
    // staying incapable of mailing anyone — which is what you want in dev when
    // debugging the digest's *content* without sending it.
    if (skipCron("daily-digest")) return;

    // Every Convex deployment runs this cron, and RESEND_API_KEY is set on all
    // of them (magic-link auth needs it in dev too). Without this guard the dev
    // deployment mails real users their dev-data digest alongside the prod one —
    // observed as two digests ~27 min apart, with overlapping but different
    // video lists. Each deployment's digestSentLog only dedupes against itself,
    // so no anti-duplicate window can catch a cross-deployment double send.
    //
    // Opt-in rather than opt-out: a new deployment stays silent by default, and
    // enabling it in dev is a deliberate `npx convex env set DIGEST_ENABLED true`.
    if (process.env.DIGEST_ENABLED !== "true") {
      console.log(
        "[daily-digest] DIGEST_ENABLED is not 'true' on this deployment, skipping.",
      );
      return;
    }

    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      console.warn("[daily-digest] RESEND_API_KEY not configured, skipping.");
      return;
    }

    // 1. Get all enabled digest preferences
    const preferences = await ctx.runQuery(
      internal.digest.getEnabledPreferences
    );

    if (preferences.length === 0) {
      console.log("[daily-digest] No enabled digests.");
      return;
    }

    console.log(
      `[daily-digest] Checking ${preferences.length} users for digest send`
    );

    let sent = 0;
    let unconfirmed = 0;
    // Videos whose answer was unusable in this run: the next follower must not
    // pay for the same answer again.
    const unusable = new Set<string>();
    const now = Date.now();

    for (const pref of preferences) {
      try {
        // 2. Check if it's the right hour in the user's timezone
        const currentHour = getCurrentHourInTimezone(pref.timezone);
        if (currentHour !== pref.sendHour) continue;

        // 3. Anti-duplicate: skip if already sent in last 20 hours
        const recentlySent = await ctx.runQuery(
          internal.digest.wasRecentlySent,
          { userId: pref.userId, sinceMs: TWENTY_HOURS_MS }
        );
        if (recentlySent) continue;

        // Anyone can sign up with someone else's address: no email, and no
        // paid summary, before its owner has confirmed it.
        const emailVerified = await ctx.runQuery(internal.auth.isEmailVerified, { userId: pref.userId });
        if (!emailVerified) {
          unconfirmed++;
          continue;
        }

        // 4. Get user's followed creators (filtered by digest-included tags)
        const creators = await ctx.runQuery(
          internal.creators.getCreatorsForDigest,
          {
            userId: pref.userId,
            includeUntagged: pref.digestIncludeUntagged,
          }
        );

        if (creators.length === 0) continue;

        const channelIds = creators.map((c: { channelId: string }) => c.channelId);

        // 5. Get recent videos (last 24 hours)
        const cutoff = new Date(now - TWENTY_FOUR_HOURS_MS).toISOString();
        const recentVideos = await ctx.runQuery(
          internal.videos.getRecentByChannels,
          { channelIds, since: cutoff, limit: MAX_DIGEST_VIDEOS }
        );

        if (recentVideos.length === 0) continue;

        // 6. Get user email and profile
        const userEmail: string | null = await ctx.runQuery(
          internal.auth.getUserEmail,
          { userId: pref.userId }
        );
        if (!userEmail) continue;

        const profile = await ctx.runQuery(
          internal.users.getProfileInternal,
          { userId: pref.userId }
        );
        const locale = resolveLocale(profile?.uiLocale);
        const strings = t[locale];

        // 7. Build React Email template and send via Resend REST API
        const siteUrl = process.env.SITE_URL ?? "https://feedmind.app";
        // HMAC-signed token — the /api/digest/unsubscribe route rejects any
        // request without a valid `token` (verifyUnsubscribeToken). Passing a
        // bare userId returned 400 on every unsubscribe link + List-Unsubscribe.
        const unsubscribeUrl = `${siteUrl}/api/digest/unsubscribe?token=${encodeURIComponent(generateUnsubscribeToken(pref.userId))}`;

        const dateStr = new Intl.DateTimeFormat(strings.dateLocale, {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: pref.timezone,
        }).format(new Date());

        const creatorMap = new Map<string, { name: string; avatarUrl: string }>(
          creators.map((c: { channelId: string; channelName: string; channelThumbnail?: string }) => [
            c.channelId,
            { name: c.channelName, avatarUrl: c.channelThumbnail ?? "" },
          ])
        );

        // Récupérer les TL;DR depuis le cache de résumés
        const takeawayMap = new Map<string, string>();
        const uncachedVideos: typeof recentVideos = [];

        for (const v of recentVideos) {
          try {
            const cached = await ctx.runQuery(
              internal.cache.summaries.getByVideoIdInternal,
              { videoId: v.videoId, depth: "rapide" }
            );
            if (cached?.summary) {
              const takeaway = extractTakeaway(cached.summary);
              if (takeaway) {
                takeawayMap.set(v.videoId, takeaway);
                continue;
              }
            }
            uncachedVideos.push(v);
          } catch (err) {
            // Treated as uncached: the video is summarized again (paid) rather
            // than dropped from the digest. Logged so a failing cache read
            // shows up as such and not only as a bill.
            console.warn(
              `[daily-digest] summary cache read failed for ${v.videoId}:`,
              err instanceof Error ? err.message : err
            );
            uncachedVideos.push(v);
          }
        }

        // Pre-summarize uncached videos via direct Claude API call
        if (uncachedVideos.length > 0 && process.env.ANTHROPIC_API_KEY) {
          console.log(
            `[daily-digest] Pre-summarizing ${uncachedVideos.length} uncached videos for ${pref.userId} (direct API)`
          );
          let preSummarized = 0;

          for (const { videoId, title, summarizeStatus: status, summarizeAttempts = 0 } of uncachedVideos) {
            if (unusable.has(videoId) || summarizeAttempts >= MAX_ATTEMPTS) continue;
            try {
              // Get transcript: check cache first, then fetch from YouTube
              let transcriptText: string;
              const cachedTranscript = await ctx.runQuery(
                internal.cache.transcripts.getInternal,
                { videoId }
              );

              if (cachedTranscript) {
                const parsed = JSON.parse(cachedTranscript.transcript);
                transcriptText = parsed.fullText ?? parsed.text ?? cachedTranscript.transcript;
              } else {
                const transcript = await fetchTranscript(videoId);
                transcriptText = transcript.fullText;

                try {
                  await ctx.runMutation(
                    internal.cache.transcripts.setInternal,
                    {
                      videoId,
                      transcript: JSON.stringify(transcript),
                      language: transcript.language,
                    }
                  );
                } catch (err) {
                  // Non-fatal, but the next run will pay for this transcript again.
                  console.warn(
                    `[daily-digest] transcript cache write failed for ${videoId}:`,
                    err instanceof Error ? err.message : err
                  );
                }
              }

              // Generate summary via direct Claude API call
              const parsed = await generateSummary(title, transcriptText);

              // Cache the summary
              await ctx.runMutation(
                internal.cache.summaries.setInternal,
                {
                  videoId,
                  depth: "rapide",
                  language: "auto",
                  summary: JSON.stringify(parsed),
                }
              );

              // Extract takeaway from the generated summary
              const takeaway = extractTakeaway(JSON.stringify(parsed));
              if (takeaway) {
                takeawayMap.set(videoId, takeaway);
              }
              preSummarized++;
            } catch (err) {
              console.warn(
                `[daily-digest] Pre-summarize ${videoId}: ${err instanceof Error ? err.message : "unknown"}`
              );
              if (err instanceof UnusableSummaryError) {
                unusable.add(videoId);
                // A batch still running for this video will write its own
                // result; "failed" now would have it submitted a second time.
                if (status === "processing") continue;
                try {
                  await ctx.runMutation(internal.videos.updateSummarizeStatus, {
                    videoId,
                    status: "failed",
                    error: err.message,
                  });
                } catch (updateErr) {
                  // The email matters more than this record.
                  console.error(
                    `[daily-digest] could not mark ${videoId} failed:`,
                    updateErr instanceof Error ? updateErr.message : updateErr
                  );
                }
              }
            }
          }

          console.log(
            `[daily-digest] Pre-summarize done for ${pref.userId}: ${preSummarized}/${uncachedVideos.length} succeeded`
          );
        }

        // Filter out videos without a takeaway (failed summarization)
        const videosWithTakeaway = recentVideos.filter(
          (v: { videoId: string }) => takeawayMap.has(v.videoId)
        );

        if (videosWithTakeaway.length === 0) {
          console.log(
            `[daily-digest] No videos with takeaway for ${pref.userId}, skipping digest`
          );
          continue;
        }

        const digestVideos: DigestVideo[] = videosWithTakeaway.map(
          (v: {
            videoId: string;
            title: string;
            channelId: string;
            durationSeconds?: number;
          }) => {
            const creator = creatorMap.get(v.channelId);
            return {
              id: v.videoId,
              title: v.title,
              creatorName: creator?.name ?? "Unknown",
              creatorAvatarUrl: creator?.avatarUrl ?? "",
              thumbnailUrl: `https://img.youtube.com/vi/${v.videoId}/mqdefault.jpg`,
              takeaway: takeawayMap.get(v.videoId) ?? "",
              duration: v.durationSeconds
                ? formatMinutes(Math.max(1, Math.round(v.durationSeconds / 60)), locale)
                : "",
              summaryUrl: `${siteUrl}/summary/${generateSummaryToken(v.videoId)}`,
              videoUrl: `https://youtube.com/watch?v=${v.videoId}`,
            };
          }
        );

        const n = videosWithTakeaway.length;
        const subject = strings.subject(n);

        const emailHtml = await render(
          DigestEmail({
            videos: digestVideos,
            date: dateStr,
            unsubscribeUrl,
            userName: undefined,
            followingCount: creators.length,
            locale,
          })
        );

        const emailRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: "FeedMind <digest@feedmind.app>",
            to: [userEmail],
            subject,
            html: emailHtml,
            headers: {
              "List-Unsubscribe": `<${unsubscribeUrl}>`,
              "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
            },
          }),
        });

        if (!emailRes.ok) {
          console.warn(
            `[daily-digest] Resend error for ${pref.userId}: ${emailRes.status}`
          );
          continue;
        }

        // 8. Log sent digest
        await ctx.runMutation(internal.digest.logSent, {
          userId: pref.userId,
          videoCount: videosWithTakeaway.length,
          videoIds: videosWithTakeaway.map((v: { videoId: string }) => v.videoId),
        });

        sent++;
      } catch (err) {
        console.error(
          `[daily-digest] Error for ${pref.userId}:`,
          err instanceof Error ? err.message : err
        );
      }
    }

    console.log(`[daily-digest] Done. Sent ${sent} digests, ${unconfirmed} skipped: email not confirmed.`);
  },
});

function getCurrentHourInTimezone(timezone: string): number {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "numeric",
      hour12: false,
    });
    return parseInt(formatter.format(new Date()), 10);
  } catch (err) {
    // Invalid timezone: skip this user rather than mail them at a wrong hour.
    console.warn(
      `[daily-digest] invalid timezone "${timezone}", digest skipped:`,
      err instanceof Error ? err.message : err
    );
    return -1;
  }
}

