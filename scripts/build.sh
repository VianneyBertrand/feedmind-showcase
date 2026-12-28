#!/usr/bin/env bash
# What Vercel runs (`pnpm build`).
#
# Production: every check that needs no build, then the Convex code and the site go online together.
# Preview of a branch: the site alone, with no database. The address below never
# exists (.invalid is reserved for that), so a preview cannot read or change real
# data, and costs nothing. The home page, the demo and the public pages work;
# signing in does not. The tests of a branch run in ci.yml.
set -euo pipefail

if [[ "${VERCEL_ENV:-}" == preview ]]; then
  export NEXT_PUBLIC_CONVEX_URL=https://preview.invalid
  export NEXT_PUBLIC_CONVEX_SITE_URL=https://preview.invalid
  # Read by the Sentry configs: a failed session check is normal here, not an error to report.
  export NEXT_PUBLIC_PREVIEW=1
  # Not a key: the Stripe client only needs a value to load.
  export STRIPE_SECRET_KEY=sk_test_preview
  # The components, one by one, at /storybook/index.html. Previews only: it needs
  # looser security rules than the site (next.config.ts and src/proxy.ts).
  # Built aside then moved: Storybook copies public/ into its output.
  rm -rf public/storybook storybook-static
  storybook build --quiet
  mv storybook-static public/storybook
  exec next build
fi

tsc --noEmit
eslint --max-warnings 0
node scripts/audit-design-tokens.mjs
pnpm audit:copies
vitest run --project unit
# A copy left by a preview build on this machine must never go online.
rm -rf public/storybook
convex deploy --cmd 'next build'
