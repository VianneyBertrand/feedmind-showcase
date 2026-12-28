#!/usr/bin/env node
/**
 * Writes the test data of `scripts/verify.sh`, one JSONL file per table, into
 * the folder given as argument.
 *
 * The videos and summaries are the ones the demo shows, put into the shape the
 * crons store. Nothing is generated, so nothing is paid for.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const out = process.argv[2];
if (!out) throw new Error('Usage: seed.mjs <output folder>');

const root = path.resolve(import.meta.dirname, '../..');
const fixtures = JSON.parse(
  await readFile(path.join(root, 'src/lib/demo/content.data.json'), 'utf8')
);

/** Same rule as `publishedAt` in src/lib/feed/frozen.ts: today never slips to yesterday. */
function publishedAt(published) {
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if ('hoursAgo' in published) {
    const at = Math.max(midnight.getTime(), now.getTime() - published.hoursAgo * 3_600_000);
    return new Date(at).toISOString();
  }
  const [h, m] = published.yesterdayAt.split(':').map(Number);
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, h, m).toISOString();
}

const seeds = [...fixtures.fr.videos, ...fixtures.en.videos];
const now = Date.now();

/** A channel only payment.spec.ts follows, whose one video waits for its summary. */
const WAITING = 'UCverify_waiting';

const tables = {
  videos: [...seeds.map((s) => ({
    channelId: s.channelId,
    videoId: s.videoId,
    title: s.title,
    publishedAt: publishedAt(s.published),
    thumbnailUrl: `https://i.ytimg.com/vi/${s.videoId}/hq720.jpg`,
    durationSeconds: s.durationSeconds,
    summarizeStatus: 'done',
    summarizeAttempts: 1,
  })), {
    channelId: WAITING,
    videoId: 'verifyWaits',
    title: 'Verify: no summary yet',
    publishedAt: new Date(now).toISOString(),
    durationSeconds: 600,
    summarizeStatus: 'pending',
    summarizeAttempts: 0,
  }],
  summaryCache: seeds.map((s) => ({
    videoId: s.videoId,
    format: 'combined',
    depth: 'rapide',
    language: 'auto',
    summary: JSON.stringify({
      content: s.content,
      tldr: s.takeaway,
      rawContent: `${s.content}\n---\nTL;DR: ${s.takeaway}`,
    }),
    cachedAt: now,
  })),
  // The creator search answers from this cache before it calls YouTube, so the
  // onboarding works without an API key. Keep in sync with account.spec.ts and payment.spec.ts.
  searchCache: [
    ['balade mentale', 'UCS_7tplUgzJG4DhA16re5Yg', 'Balade Mentale'],
    ['veritasium', 'UCHnyfMqiRRG1u-2MsSQLbXA', 'Veritasium'],
    ['waiting', WAITING, 'Verify waiting'],
  ].map(([query, channelId, channelTitle]) => ({
    query: `channel:${query}`,
    results: [{ channelId, channelTitle, description: '', thumbnailUrl: 'https://yt3.ggpht.com/verify' }],
    expiresAt: now + 24 * 3_600_000,
  })),
};

await mkdir(out, { recursive: true });
for (const [table, rows] of Object.entries(tables)) {
  await writeFile(path.join(out, `${table}.jsonl`), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
}
console.log(Object.entries(tables).map(([t, rows]) => `${rows.length} ${t}`).join(', '));
