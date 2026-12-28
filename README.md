# FeedMind

FeedMind turns the YouTube channels you follow into something you can read. New videos are summarized automatically and sent to you in one daily email.

**[feedmind.app](https://feedmind.app)** · **[Try the demo](https://feedmind.app/demo)** (no account needed)

![The FeedMind feed: each new video with its takeaway](docs/images/feed.webp)

| A summary | The daily email |
|---|---|
| ![A video summary with its key points](docs/images/summary.webp) | ![The daily digest email](docs/images/digest.webp) |

## What it does

- **Feed**: new videos from the creators you follow, each with a short takeaway. Filter by creator or favorites.
- **Summaries**: a short narrative and the key points, streamed live if the video has not been summarized yet. Copy, or export to Markdown and PDF.
- **Daily digest**: one email a day, at the hour you choose in your own time zone.
- **Search by meaning**: find a video from what it talks about, not only from its title.
- **Plans**: Free, Pro and Premium, with Stripe Checkout and the Stripe billing portal.
- **English and French** interface.

## Stack

Next.js 16 (App Router), React 19, strict TypeScript, Tailwind CSS 4 and shadcn/ui on the front. [Convex](https://convex.dev) for the database, backend functions and scheduled jobs. Better Auth, Anthropic Claude, Voyage AI embeddings, Stripe, Resend and React Email, Sentry. Hosted on Vercel.

## How it works

```mermaid
flowchart TB
  RSS[YouTube RSS, every 30 min] --> Transcript[Get the transcript]
  Transcript --> Batch[Claude, Batch API]
  Click[Click on a video with no summary] --> Stream[Claude, streaming]
  Batch --> DB[(Convex)]
  Stream --> DB
  DB --> Feed[Feed and search]
  DB --> Digest[Daily email, per time zone]
```

Everything that runs on a schedule lives in Convex (`convex/crons.ts`). Next.js serves the interface and the few routes that need a server: live summaries, Stripe and links from emails.

### Decisions worth a look

- **One summarizer, three ways to call it.** Scheduled jobs use the Batch API at half the price, the digest calls Claude directly, and a click streams the answer. All three share one prompt, one model and one parser, so the same video never gets two kinds of summary. See [`convex/lib/summarize.ts`](convex/lib/summarize.ts).
- **Scheduled jobs are off by default.** Convex gives every deployment the same schedule, so a development copy would quietly pay for the same work twice. Each job checks a switch first. See [`convex/lib/cronGuard.ts`](convex/lib/cronGuard.ts).
- **An unknown Stripe price never changes a plan.** A missing setting could otherwise downgrade a customer who has just paid. The webhook fails instead, and Stripe tries again. See [`src/lib/stripe-plans.ts`](src/lib/stripe-plans.ts).
- **Links in emails are signed.** Summary and unsubscribe links carry an HMAC signature, so nobody can guess one. See [`convex/lib/signedToken.ts`](convex/lib/signedToken.ts).
- **Guests have a real limit.** Their summaries are counted in the database, per IP address and overall, not only in the browser. See [`convex/usageTracking.ts`](convex/usageTracking.ts).

## How it was built

With [Claude Code](https://claude.com/claude-code), and with rules that a machine enforces rather than remembers.

- [`CLAUDE.md`](CLAUDE.md): the rules of the code, its traps, and why.
- [`docs/PRODUCT.md`](docs/PRODUCT.md) and [`DESIGN.md`](DESIGN.md): what the product refuses to be, and every colour, type style and component.
- [`.claude/skills/`](.claude/skills): four skills used on this project. `verify` walks the whole app in a real browser before a change is called done; `design-ui`, `copywriting` and `marketing-produit` (in French) cover screens, texts and audience.
- [`docs/FRONT.md`](docs/FRONT.md): the checks that block a merge: types, accessibility lint, design tokens, copied code, tests, page weight, and every shared component in **Storybook** (`pnpm storybook`).

This is a public copy of the code, without its history and without the owner's details.

## Run it locally

You need Node.js 22 or later, pnpm 10 and a free Convex account.

```bash
pnpm install
cp .env.example .env.local
npx convex dev --once
```

The last command creates your Convex development project and writes its address to `.env.local`. It can stop on a missing variable the first time: fill in the two lists described in [`.env.example`](.env.example), then run it again.

```bash
pnpm dev
```

This starts Next.js on [localhost:3000](http://localhost:3000) and keeps Convex in sync.

The feed starts empty because scheduled jobs are off. This runs the fetch once. It spends Claude credits: a first run summarizes up to 15 recent videos for each of the six channels the app suggests, and the results arrive within about an hour and a half.

```bash
npx convex env set CRONS_ENABLED true
npx convex run cron/fetchVideos:run
npx convex env remove CRONS_ENABLED
```

## Tests

```bash
pnpm test        # unit, component and Convex tests (Vitest)
pnpm lint
pnpm test:e2e    # the public demo in a real browser (Playwright)

bash scripts/verify.sh quick   # the whole app, from sign-up to a deleted account
```

`verify.sh` needs no account and no key: it starts a throwaway local Convex, fills it with the landing page's videos, and removes it afterwards.

The tests cover the summary pipeline, access rules between accounts, plan limits, quotas and the Stripe price mapping. GitHub Actions runs types, lint, tests, a dependency audit and a secret scan on every pull request. Vercel runs the tests again and does not deploy if one fails.

## Project structure

```
convex/        Database schema, backend functions, scheduled jobs
  cron/        Fetch, summarize, retry, digest, cleanup
  lib/         Shared logic: summaries, transcripts, tokens, search ranking
emails/        React Email templates
src/app/       Pages and API routes
src/components/
src/hooks/
src/lib/       i18n, exports, Stripe, guest mode
tests/         unit/, convex/, e2e/ and verify/
DESIGN.md      Design tokens and interface rules
```
