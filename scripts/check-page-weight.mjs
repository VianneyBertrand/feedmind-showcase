/**
 * Fails when a public page asks for more JavaScript than its budget.
 *
 * Run after a preview build (`VERCEL_ENV=preview pnpm build`), which needs no
 * database: it starts that build, reads each page and adds up the scripts its
 * HTML names, compressed. Scripts loaded later by the page are not counted.
 */
import { spawn } from "node:child_process";
import { gzipSync } from "node:zlib";

/** KB, compressed: what each page weighed on 27/12/2026 plus about 5%. */
const BUDGET = {
  "/": 446,
  "/demo": 445,
  "/pricing": 377,
  "/login": 419,
  "/privacy": 376,
};
const PORT = 3397;
const BASE = `http://localhost:${PORT}`;

// A server already there would be measured in place of this build.
if (await fetch(BASE).then(() => true, () => false)) {
  throw new Error(`Port ${PORT} is taken: stop what listens there first`);
}

const server = spawn("node_modules/.bin/next", ["start", "-p", String(PORT)], {
  // Its own log is noise here: every page reports the database that does not exist.
  stdio: "ignore",
  env: {
    ...process.env,
    NEXT_PUBLIC_CONVEX_URL: "https://preview.invalid",
    NEXT_PUBLIC_CONVEX_SITE_URL: "https://preview.invalid",
    NEXT_PUBLIC_PREVIEW: "1",
    STRIPE_SECRET_KEY: "sk_test_preview",
  },
});

async function get(path) {
  const res = await fetch(BASE + path, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res;
}

async function ready() {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error("next start stopped: is there a build?");
    try {
      return await get("/privacy");
    } catch {
      // Not listening yet.
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  throw new Error("next start did not answer in 20 s");
}

const sizes = new Map();
async function size(src) {
  if (!sizes.has(src)) sizes.set(src, gzipSync(Buffer.from(await (await get(src)).arrayBuffer())).length);
  return sizes.get(src);
}

try {
  await ready();
  for (const [page, budget] of Object.entries(BUDGET)) {
    const html = await (await get(page)).text();
    const scripts = new Set([...html.matchAll(/<script[^>]+src="(\/_next\/[^"]+)"/g)].map((m) => m[1]));
    if (scripts.size === 0) throw new Error(`${page} names no script: the check is blind`);
    let total = 0;
    for (const src of scripts) total += await size(src);
    const kb = Math.round(total / 1024);
    const over = kb > budget;
    if (over) process.exitCode = 1;
    console.log(`${over ? "✗" : "✓"} ${page.padEnd(10)} ${kb} KB of ${budget}`);
  }
} finally {
  server.kill();
}
