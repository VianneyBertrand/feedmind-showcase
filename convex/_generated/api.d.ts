/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as auth from "../auth.js";
import type * as cache_search from "../cache/search.js";
import type * as cache_summaries from "../cache/summaries.js";
import type * as cache_thumbnailColors from "../cache/thumbnailColors.js";
import type * as cache_transcripts from "../cache/transcripts.js";
import type * as channelChecks from "../channelChecks.js";
import type * as creators from "../creators.js";
import type * as cron_autoSummarize from "../cron/autoSummarize.js";
import type * as cron_cleanupCache from "../cron/cleanupCache.js";
import type * as cron_dailyDigest from "../cron/dailyDigest.js";
import type * as cron_fetchVideos from "../cron/fetchVideos.js";
import type * as cron_pollSummarizeBatch from "../cron/pollSummarizeBatch.js";
import type * as cron_retrySummarize from "../cron/retrySummarize.js";
import type * as cron_staleVideos from "../cron/staleVideos.js";
import type * as crons from "../crons.js";
import type * as digest from "../digest.js";
import type * as email from "../email.js";
import type * as embeddings from "../embeddings.js";
import type * as feed from "../feed.js";
import type * as feedStatus from "../feedStatus.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_channelVideos from "../lib/channelVideos.js";
import type * as lib_cronGuard from "../lib/cronGuard.js";
import type * as lib_demoChannels from "../lib/demoChannels.js";
import type * as lib_embeddableText from "../lib/embeddableText.js";
import type * as lib_enrichVideos from "../lib/enrichVideos.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_planChannels from "../lib/planChannels.js";
import type * as lib_pollSchedule from "../lib/pollSchedule.js";
import type * as lib_rankResults from "../lib/rankResults.js";
import type * as lib_readingTime from "../lib/readingTime.js";
import type * as lib_rss from "../lib/rss.js";
import type * as lib_signInRecord from "../lib/signInRecord.js";
import type * as lib_signedToken from "../lib/signedToken.js";
import type * as lib_summarize from "../lib/summarize.js";
import type * as lib_summarizeFailure from "../lib/summarizeFailure.js";
import type * as lib_summarizeScheduling from "../lib/summarizeScheduling.js";
import type * as lib_summaryState from "../lib/summaryState.js";
import type * as lib_takeaway from "../lib/takeaway.js";
import type * as lib_tierLimits from "../lib/tierLimits.js";
import type * as lib_transcript from "../lib/transcript.js";
import type * as lib_verifiedChannels from "../lib/verifiedChannels.js";
import type * as lib_voyage from "../lib/voyage.js";
import type * as migrateGuest from "../migrateGuest.js";
import type * as search from "../search.js";
import type * as usageTracking from "../usageTracking.js";
import type * as users from "../users.js";
import type * as videos from "../videos.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  auth: typeof auth;
  "cache/search": typeof cache_search;
  "cache/summaries": typeof cache_summaries;
  "cache/thumbnailColors": typeof cache_thumbnailColors;
  "cache/transcripts": typeof cache_transcripts;
  channelChecks: typeof channelChecks;
  creators: typeof creators;
  "cron/autoSummarize": typeof cron_autoSummarize;
  "cron/cleanupCache": typeof cron_cleanupCache;
  "cron/dailyDigest": typeof cron_dailyDigest;
  "cron/fetchVideos": typeof cron_fetchVideos;
  "cron/pollSummarizeBatch": typeof cron_pollSummarizeBatch;
  "cron/retrySummarize": typeof cron_retrySummarize;
  "cron/staleVideos": typeof cron_staleVideos;
  crons: typeof crons;
  digest: typeof digest;
  email: typeof email;
  embeddings: typeof embeddings;
  feed: typeof feed;
  feedStatus: typeof feedStatus;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/channelVideos": typeof lib_channelVideos;
  "lib/cronGuard": typeof lib_cronGuard;
  "lib/demoChannels": typeof lib_demoChannels;
  "lib/embeddableText": typeof lib_embeddableText;
  "lib/enrichVideos": typeof lib_enrichVideos;
  "lib/errors": typeof lib_errors;
  "lib/planChannels": typeof lib_planChannels;
  "lib/pollSchedule": typeof lib_pollSchedule;
  "lib/rankResults": typeof lib_rankResults;
  "lib/readingTime": typeof lib_readingTime;
  "lib/rss": typeof lib_rss;
  "lib/signInRecord": typeof lib_signInRecord;
  "lib/signedToken": typeof lib_signedToken;
  "lib/summarize": typeof lib_summarize;
  "lib/summarizeFailure": typeof lib_summarizeFailure;
  "lib/summarizeScheduling": typeof lib_summarizeScheduling;
  "lib/summaryState": typeof lib_summaryState;
  "lib/takeaway": typeof lib_takeaway;
  "lib/tierLimits": typeof lib_tierLimits;
  "lib/transcript": typeof lib_transcript;
  "lib/verifiedChannels": typeof lib_verifiedChannels;
  "lib/voyage": typeof lib_voyage;
  migrateGuest: typeof migrateGuest;
  search: typeof search;
  usageTracking: typeof usageTracking;
  users: typeof users;
  videos: typeof videos;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
};
