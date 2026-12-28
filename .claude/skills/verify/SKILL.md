---
name: verify
description: Check FeedMind end to end in a real browser before saying "done", from sign-up to a deleted account. Use after any change to a page, the feed, a summary, onboarding, sign-in, settings, the daily email, the exports, an API route or Convex code, before opening or updating a pull request, and when the owner asks "does it work?", "check it", "test it", « ça marche ? », « vérifie ». Not for a change of colour, wording or spacing, where one capture is enough.
---

# Verify FeedMind

Goal: prove that someone can still sign up, follow a creator and read a summary, and show what they see. Nothing is
real: the database is a local, throwaway Convex, the videos come from the landing page, no email leaves and no paid
service is called. No account or key is needed.

## Run

```bash
bash scripts/verify.sh setup   # once, on a new machine or in the cloud
bash scripts/verify.sh quick   # English on a computer, French on a phone
bash scripts/verify.sh full    # both languages on both, plus types, lint and unit tests
bash scripts/verify.sh serve   # start the app and leave it running, to look at one screen
```

- **quick** after a change to a screen or a flow, **full** once, before proposing the merge into `main`.
- **Nothing to run** for a colour, an image, a spacing or a word: take one capture with `serve`.
- It takes a few minutes: run it in the background.
- **In the cloud**, the environment must allow `version.convex.dev`, where Convex looks up its local version. If it is
  blocked, say so and stop: only the owner can add it, in the environment's settings.
- **On a machine that also serves a live site**: one check at a time, `quick` only, with `nice -n 10`. The script
  refuses to start without enough memory: do not work around it.
- It refuses to run in a folder already connected to Convex (`.env.local`, `.convex`): use a fresh clone.

## Look, do not just read the ✓

The script sees a page in error, a console error, a horizontal overflow, a broken image, a raw translation key, a raw
character code (`\u00e9`), a value cut off in a select and a text in the other language. It does not see a wrong text or
an ugly screen. Open the captures the change touches (`captures/`) and the exports (`exports/`):

- the same title, creator, reading time and length on the card, in the summary, in the email and in the PDF;
- French says "tu"; dates and hours follow the language;
- on the phone: nothing cut, edges aligned, whole buttons.

Thumbnails are plain blue rectangles on purpose: outside images are replaced.

## If it fails

1. Read the log it names, then `next.log` and `convex.log`, before changing anything.
2. To replay one check: `serve`, then `source <folder>/env.sh` and
   `pnpm exec playwright test --config=playwright.verify.config.ts -g "sign up"`.
3. Unclear cause: run it on `main`. Does the failure come from the change?
4. Fix the cause. Never remove a check, extend a delay or hide an error to get a ✓.

A check that was missing to see a defect is added to `tests/verify/`, in the same pull request.

## Known gaps on 27/12/2026

One defect the check meets and lets through. Whoever fixes it makes its check strict again in
`tests/verify/account.spec.ts`:

- the exported PDF has no picture of the creator: the site's own policy (`connect-src` in `src/proxy.ts`) blocks it.

## Say what is proven

In the report: the mode and its result, what was looked at by eye, one phone and one computer capture for a visible
change, and what was not checked.

What the check covers of the services it never calls, and what only the owner can see on the live site:

| | Covered | Not proven |
|---|---|---|
| Login link | asked for, opened, signed in, refused the second time (`login.spec.ts` reads it in `convex.log`) | the email arrives |
| Google | the button leaves for Google with the right return address | the sign-in itself |
| Payment | a signed message from Stripe gives Pro, another ends it (`payment.spec.ts`) | the Stripe page, a real charge, the first message after a purchase (unit test only) |
| Address check | sent at sign-up and on demand, opened, a new summary refused before and not after (`email-check.spec.ts`) | the email arrives |
| Emails | the look of the daily, welcome, login, address check and deletion emails | they arrive, and not in spam |

Nor does it prove the quality of a summary written by the AI, Safari or a real iPhone, or the live site (`e2e.yml` checks
its demo after each deployment).
