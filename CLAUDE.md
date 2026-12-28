# FeedMind

Turns the YouTube channels you follow into short summaries and one daily email. Live at feedmind.app, French and English.
Next.js 16, strict TypeScript, Tailwind 4, shadcn/ui, Convex, Better Auth, Anthropic Claude, Stripe, Resend. Hosted on Vercel.

This file holds what the code does not say: rules, traps, and why. No file lists, component names or test counts: they go
stale. 200 lines at most. When a rule changes, change it here in the same pull request.

## Where things are

- `README.md`: what the product does, how to run it, the decisions worth a look
- `docs/PRODUCT.md`: who it is for, what we promise and what we refuse. Read it before changing what the product does.
- `DESIGN.md`: every colour, type style and component. Read it before touching a screen.
- `docs/FRONT.md`: the checks that block, and why. A budget or an exemption changes only with the owner's yes.
- `.env.example`: every variable and which side needs it.
- `.claude/skills/`: `verify` before saying "done", `design-ui` for any screen, `copywriting` for a text that must convince,
  `marketing-produit` for who it is for and why

## Commands

```bash
pnpm dev                        # Next.js and Convex
npx tsc --noEmit && pnpm lint --max-warnings 0   # types and lint: blocking in CI, the report is at zero
pnpm test                       # unit and Convex tests
pnpm test:stories               # accessibility; one story per state of each shared component, `pnpm storybook` to look
pnpm audit:tokens && pnpm audit:copies   # values written by hand; copied code (1% at most)
bash scripts/verify.sh quick    # the whole app in a real browser, on a throwaway database
npx convex logs --history 50    # one-shot read; without --history it streams forever
```

`pnpm build` **deploys Convex** (`scripts/build.sh`): to check that the code compiles, `VERCEL_ENV=preview pnpm build`.
A branch's preview on Vercel is that build: no database, so the public pages, `/demo` and `/storybook/index.html` only.
Merging into `main` puts the site and its Convex code online within minutes.

## Rules of the product

- The interface and the emails exist in French ("tu" everywhere) and in English: always change both.
- One summary format for everyone. No type detection, no per-user summary language.
- A summary follows the language of the video's **title** (`languageRule` in `convex/lib/summarize.ts`), because YouTube can
  serve an English transcript for a French video. Keep the examples of the prompt in English: French ones made English
  videos come out in French.
- An unknown video length shows no time bar, never a guess. Reading time is 230 words a minute (`convex/lib/readingTime.ts`).
- The digest only sends videos that have a takeaway.
- `/demo` is a shop window: well-known creators and real videos, chosen by the owner and frozen in `src/lib/demo/`, always
  dated today or yesterday. It reads no database and calls no AI. A summary there is written from the video's transcript.
- The app suggests the creators of `convex/lib/demoChannels.ts`: three of `/demo` per language, not all, because the RSS job
  always fetches them and we pay for their summaries.
- The landing page shows videos of `/demo` too (`landing-fixtures.ts`), and its clips are films of them: `pnpm record:landing`.

| | Guest | Free | Pro (6.99) | Premium (14.99) |
|---|---|---|---|---|
| New summaries | 20 in the browser; 20 a day per IP and 40 a day for all guests on the server | 50 in total | Unlimited | Unlimited |
| Creators | Demo list | 3 | 20 | Unlimited |
| Favorites and export | No | Yes | Yes | Yes |

For a signed-in user, a video under 60 seconds does not use a summary (a free account gets 10 new ones a day), and the popular
creators added at sign-up do not use a place. The server enforces the limits (`convex/lib/tierLimits.ts`,
`convex/usageTracking.ts`, `/api/summarize`).

- A user's summary is counted before anything is paid, and given back when the model was not. If it cannot be counted, the
  answer is 503. One closed before the end is still finished and stored, or opening it again later would pay twice.
- Leaving a larger plan deletes nothing. The creators past the new limit are paused, last followed first
  (`convex/lib/planChannels.ts`): we pay for none of their new videos and the digest leaves them out. A click still
  summarizes one.
- `creators.follow` is the only way to follow a channel of one's choice. A second one once skipped the limit.

## Summaries

`convex/lib/summarize.ts` owns the only prompt, the only model and the only parser. Three ways to call it:

| | When | Where |
|---|---|---|
| Batch (half price) | after each RSS fetch | `cron/autoSummarize.ts`, then `cron/pollSummarizeBatch.ts` |
| Direct | when the digest finds a missing summary | `cron/dailyDigest.ts` |
| Streaming | a click on a video with no summary | `src/app/api/summarize/route.ts` |

- Next.js imports from `convex/lib/`, never the reverse. Convex has no `@/` alias: no import from `src/` there.
- `rawContent` is stored so that the parsing can be redone without paying again. Never display it: screens read `content`.
- Turn a model answer into a summary with `readSummary` only: it refuses a cut, refused or empty answer, which the API reports
  as a success.
- Summaries never expire: rebuilding one costs money, and emails link to them. Other caches last 30 days or less.
- Write a summary by video and depth, as the readers look it up. Matching on `format` once created rows nobody read.
- Transcripts come from `convex/lib/transcript.ts`: scraping, then TranscriptAPI, then Supadata. A rate limit is never retried.
- The crons never summarize a video first seen over 7 days ago (`AUTO_SUMMARY_MAX_AGE_MS`): a channel back from a pause
  would bring its whole backlog. It waits for a click.
- A failed video is retried every 2 hours, 3 times at most. An Anthropic outage or an empty balance does not use a try
  (`convex/lib/summarizeFailure.ts`).
- The batch poller spaces out its checks because each one is billed. Its total must stay under
  `STALE_AFTER_MS` (2 h) in `cron/retrySummarize.ts`.

## New videos

`convex/lib/channelVideos.ts` reads a channel's RSS feed, then YouTube's official API if the feed fails (these feeds go
down for hours). Both must give the same videos, dates and titles: a change to one is a change to the other.

- One backup read costs one unit of the 10,000 a day YouTube gives for free. The limits are in that file, with the sum.
- `channelChecks` holds the last result for each channel: `source` says who answered, `error` why nobody did. "No new
  video" and "could not look" must stay two different things.

## Convex

### `CRONS_ENABLED`: which deployment runs the scheduled jobs

Every deployment receives the schedule of `convex/crons.ts`. Without a guard, a development copy pays for the same work a
second time, which once pushed the account over the free plan. `convex/lib/cronGuard.ts` keeps all four jobs off unless
`CRONS_ENABLED` is exactly `true`: production only. `DIGEST_ENABLED` is a second switch, for emails. Never turn either on
elsewhere without the owner's yes, and turn it off when done.

### Traps

- Never `.collect()` a table whose rows hold a vector or a transcript: it hits the 16 MB read limit. `.take(500)` does too:
  the nightly cleanup failed that way every night, and used half of the free plan's monthly reads.
- `embeddings.backfill` and `videos.fillDurations` work one page at a time: loop on `cursor` until `done`. `indexed === 0`
  does not mean finished.
- `folders` and `expandedSections` are unused. They stay in the schema because old rows must validate. `creatorTags` looks
  unused but is live: `migrateGuest` fills it and the feed reads it.
- Tests live in `tests/convex/`, not in `convex/`, which is type-checked at deployment.

## Security

### `INTERNAL_API_SECRET`: Convex functions only our server may call

Next.js can only call public Convex functions, and the Convex address is in the browser bundle. So every function meant
for our server alone takes a `secret` and starts with `requireInternalSecret()` (`convex/lib/auth.ts`). That covers plans,
quotas, account deletion and all caches: a write into a cache would put text into the feed, the emails and the prompt.

- A new public function takes the user from the session (`requireAuth`), never from an argument, or takes the secret.
- Each new guarded function gets its tests in `tests/convex/publicApiSecurity.test.ts`: no secret, wrong secret, unset.
- `INTERNAL_API_SECRET` and `CRON_SECRET` must have the same value in Next.js and in Convex. A mismatch on the first breaks
  caches, payments and quotas. A mismatch on the second breaks every link in the emails.

### Who is calling

- `src/lib/auth/resolve-caller.ts` answers guest, user or error. A lookup that throws is a 503, never a guest: that mistake
  served signed-in users as guests for months.
- The browser follows the same rule (`src/lib/auth/context.tsx`): a session check that fails is asked again, and the
  last sure answer holds meanwhile.
- The guest budget is spent only when a summary has to be generated. If it cannot be checked, the answer is 503. A guest
  cannot use `bypassCache`. The IP is stored as a keyed hash, never raw.
- **Nothing is summarized at our cost for an account whose email is not checked**: `/api/summarize` answers 403, the crons only
  pay for channels a checked account follows, within its plan (`convex/lib/verifiedChannels.ts`), and the daily email is not sent. Google and
  the login link check the address; a password sign-up gets a link (`emails/verify-email.ts`).
- That link only works while signed in to the account. Otherwise a stranger could sign up with your address and use your click.
- The video title in the prompt comes from our `videos` table or YouTube, never from the request: the summary is shared.
  So do a channel's name and picture, shown on the public pages: `creators.follow` reads them in the stored search results.
- The owner (`ADMIN_EMAILS`, checked email only) has no summary limit, the hourly one per IP included.

### Links in emails

`convex/lib/signedToken.ts` signs summary and unsubscribe links. Next.js gives the `[token]` parameter still encoded to the
page and decoded to `generateMetadata`: always go through `decodeRouteToken` (`src/lib/summary/route-token.ts`).

## Payments

- **An unknown Stripe price is never `free`** (`src/lib/stripe-plans.ts`). The webhook answers 500, Stripe retries, and the
  plan does not change. The old fallback downgraded customers who had just paid.
- **One subscription per customer.** `/api/checkout` asks Stripe first, and opens the billing portal to change an existing
  plan. The live portal must allow plan switching for both products.
- The end of a subscription is ignored when the account already runs on another one.
- **Deleting an account goes through `DELETE /api/account`**, which cancels the subscription first. If Stripe fails, nothing
  is deleted.
- `users.deleteAccount` also erases Better Auth's own tables (`convex/lib/signInRecord.ts`). A browser's token outlives
  the account by a few minutes, so `createProfile` refuses a user with no sign-in record: a page left open used to bring
  the account back. To look: `npx convex data --component betterAuth user`.

## No silent failure

The defect this project keeps producing is a job that fails while looking fine.

- A failure that changes what the code believes is surfaced, never caught: an unreadable cache is a 503, not a miss that
  pays the model again.
- Best-effort work logs its failure with a `[module]` prefix. Never log a secret, a token, an email or a raw IP.
- In the browser, an expected and harmless failure gets a one-line comment that names it. No bare `catch {}`.
- The user is told when their action failed (`errors.*` keys, as a toast).
- A route that answers 5xx calls `reportError` (`src/lib/report-error.ts`), because Sentry only sees errors that escape a
  handler. Convex errors are only in the Convex logs.
- To know if a job worked, check its effect in the database, not the value it returns.

## Tests

- Vitest runs in node: a component test starts with `// @vitest-environment jsdom`. `globals` is off, so `tests/setup.ts`
  registers Testing Library's `cleanup`.

## Tailwind v4 + DESIGN.md

`src/app/globals.css` holds the values, `DESIGN.md` describes them. `pnpm audit:tokens` finds most mistakes below.

- **Use the shadcn names in the code** (`bg-background`, `text-muted-foreground`), not those of `DESIGN.md` (`ink`, `canvas`):
  `@theme inline` links the two. Never declare `--primary` or `--background` in `:root`.
- **One type style per text**: `text-body`, `text-title-sm`. Never add `font-*`, `leading-*` or `tracking-*`, and never use
  `text-sm` or `text-lg`: pick another style, or add one to `DESIGN.md`.
- No raw Tailwind colour (`text-gray-500`), and never two colour or two type classes on one element.
- **`style={{ }}` is for values known only at run time**, such as a thumbnail's colour. Between two known ones, use `cn()`.
- **New colour**: add it to `DESIGN.md`, `:root`, `.dark` and `@theme inline`. Without the last, the class does not exist.
- `designmd-live` edits the colours live. Its port, 3030, is written in both `src/proxy.ts` and `src/app/layout.tsx`.

**Before deleting code**: some translation keys are built at run time (`upgrade.${tier}…`, `profile.${tier}Perks`,
`landing.record.folder_…`), so a plain search says they are unused. While `pnpm record:landing` films, edit no file.
