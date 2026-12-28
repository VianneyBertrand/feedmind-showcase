import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Fetch new videos from RSS feeds every 30 minutes
crons.interval(
  "fetch-videos",
  { minutes: 30 },
  internal.cron.fetchVideos.run
);

// Daily digest check every hour (timezone-aware send)
crons.interval(
  "daily-digest",
  { hours: 1 },
  internal.cron.dailyDigest.run
);

// Retry failed auto-summarizations every 2 hours
crons.interval(
  "retry-summarize",
  { hours: 2 },
  internal.cron.retrySummarize.run
);

// Cleanup expired cache entries daily at 3am UTC
crons.cron(
  "cleanup-cache",
  "0 3 * * *",
  internal.cron.cleanupCache.run
);

export default crons;
