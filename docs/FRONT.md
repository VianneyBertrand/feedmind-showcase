# Front end: the checks that block

## Decision, 2026-12-27

The owner wants the front end to meet the `refonte-front` and `addy-front-end` skills, "compliant, reglo".
No rebuild: the tools are already the ones a rebuild would pick, so the same app is brought up to the rules, one step at
a time, each with their approval. A rewrite was ruled out as risk with no gain.

Code written with an AI copies what it finds, so the rules are enforced by a machine rather than remembered.

## What blocks

| Check | Command | Pull request (CI) | Production build |
|---|---|---|---|
| Types | `npx tsc --noEmit` | yes | yes |
| Lint: every `jsx-a11y` rule, no text typed into a screen | `pnpm lint --max-warnings 0` | yes | yes |
| Colours and text sizes written by hand | `pnpm audit:tokens` | yes | yes |
| Copied code, 1% at most | `pnpm audit:copies` | yes | yes |
| Tests | `pnpm test` | yes | yes |
| Accessibility of each shared component, in Storybook | `pnpm test:stories` | yes | no |
| JavaScript of five public pages | `pnpm check:weight` | yes | no |

The production build deploys the database code before anything could be measured, so the weight is checked on the pull
request only. The component checks need a browser, which the build machine does not have.

On 2026-12-27 each check was tried against a deliberate bad change (a type error, a typed text, a typed label, a picture
without a description, a clickable `div`, a forced tab order, a palette colour, a hex colour, a bracketed text size, a
hand-set font weight, a copied file, a page over budget). All twelve were refused.

## On the whole app

`bash scripts/verify.sh`, before a merge. On every screen it meets, from sign-up to a deleted account: axe (WCAG 2.2 AA
and its good practices), no sideways scroll at 320, 768, 1024 and 1440 px, and the harness's own checks. It also walks
sign-in, pricing and the demo with Tab: skip link first, and an outline on every stop. `keyboard.spec.ts` then
lives a signed-in account with the keyboard alone: onboarding, a summary, creators, settings, sign-out.

Added 2026-12-28, after it found that no button showed where the keyboard was: in Tailwind 4, `outline-none` also
cancels the `focus-visible:outline-2` written after it.

## Components (Storybook)

`pnpm storybook`, or `/storybook/index.html` on a branch's preview. Each shared component has a story for each of its
states, next to it (`*.stories.tsx`). Every story is rendered in a real browser, on a phone and a computer, in French
(dark and light) and in English, and fails on any accessibility problem axe finds. Screens get their stories as each one is redone.

The database and the account are faked in `.storybook/`: nothing is reached, nothing costs.

Storybook is never published on feedmind.app: it needs scripts the site's security policy refuses, and a frame the
site forbids. The preview build alone makes it and loosens those two rules for `/storybook/`.

The first run, 2026-12-27, found a creator's name read twice by screen readers (their picture repeated it) and a red too
weak to read in the dark theme. Both are fixed.

## Exemptions

- The two legal pages are written in French only: the French text binds.
- `RecordPanes.tsx` and `MailRow.tsx` draw another product's mail window in that product's colours. `global-error.tsx` and the
  unsubscribe page must work with no stylesheet.
- The Google logo, and black over a picture, a video or behind a dialog. The list is in the audit script.
- `jsx-a11y/prefer-tag-over-role` is off: email tables need `role="presentation"`.
- A disabled lint rule says why on its line.
- The open list of `Select` ignores `aria-hidden-focus`: Radix hides the page behind the list and keeps the focus in it.

## Not covered

- A text built in code (a toast given a plain string) is not seen by lint.
- The emails keep their own palette: a mail program does not read the stylesheet.
- Scripts a page loads after the first ones are not weighed.
- A story fails on what axe finds, not on a layout that looks wrong.
