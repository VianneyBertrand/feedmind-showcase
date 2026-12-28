#!/usr/bin/env bash
# Runs FeedMind end to end on a throwaway copy of its database, then checks it
# in a real browser. No account, no key, no paid call, no email sent.
#
#   bash scripts/verify.sh setup   once, on a new machine or in the cloud
#   bash scripts/verify.sh quick   English on a computer, French on a phone
#   bash scripts/verify.sh full    both languages on both, plus types, lint and tests
#   bash scripts/verify.sh serve   start the app and leave it running, to look at it
#
# Results go to a temporary folder, printed at the end (or $VERIFY_OUT).
set -euo pipefail
set -m # each background job gets its own process group, so `stop` ends its children too

cd "$(dirname "${BASH_SOURCE[0]}")/.."
MODE="${1:-quick}"
PORT=3310
MIN_MEMORY_MB=2500 # Next.js, Convex and Chrome together
ROOMY_MB=8000      # enough to run everything at once
ROOMY_CPUS=8       # as much: on 4 cores, checks that run at once time out
MARKER=.convex/.verify

fail() {
  echo "✗ $*" >&2
  exit 1
}

if [[ "$MODE" == setup ]]; then
  pnpm install --frozen-lockfile
  # Claude Code in the cloud ships its own Chrome (CHROME_PATH) and blocks this download.
  [[ -n "${CHROME_PATH:-}" ]] || pnpm exec playwright install chromium
  echo "✓ Ready: bash scripts/verify.sh quick"
  exit 0
fi
[[ "$MODE" =~ ^(quick|full|serve)$ ]] || fail "Unknown mode: $MODE (setup, quick, full or serve)"
[[ -d node_modules/convex ]] || fail "Missing dependencies: bash scripts/verify.sh setup"

# A folder connected to a real Convex deployment is never touched.
clean() { rm -rf .convex .env.local; }
if [[ -f "$MARKER" ]]; then
  clean # left behind by a run that was killed
elif [[ -e .env.local || -e .convex ]]; then
  fail "This folder already has a Convex setup (.env.local or .convex). Run this in a fresh clone or in the cloud."
fi

ROOMY=false
WORKERS=2
if [[ -r /proc/meminfo ]]; then
  free_mb=$(awk '/MemAvailable/ { print int($2 / 1024) }' /proc/meminfo)
  ((free_mb >= MIN_MEMORY_MB)) || fail "$free_mb MB of free memory, $MIN_MEMORY_MB needed. Nothing was started."
  ((free_mb < ROOMY_MB || $(nproc) < ROOMY_CPUS)) || { ROOMY=true WORKERS=4; }
fi
! (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null || fail "Port $PORT is taken: is another check running?"

export VERIFY_OUT="${VERIFY_OUT:-$(mktemp -d "${TMPDIR:-/tmp}/feedmind-verify.XXXXXX")}"
export VERIFY_URL="http://localhost:$PORT" VERIFY_WORKERS=$WORKERS
mkdir -p "$VERIFY_OUT/captures" "$VERIFY_OUT/exports"
JOBS=()
stop() {
  for pid in ${JOBS[@]+"${JOBS[@]}"}; do kill -- "-$pid" 2>/dev/null || true; done
  wait 2>/dev/null || true
  clean
}
trap stop EXIT
trap 'exit 130' INT TERM

# wait_for <what> <log> <seconds> <command that succeeds once it is ready>
wait_for() {
  local what=$1 log=$2 deadline=$((SECONDS + $3))
  shift 3
  until "$@" >/dev/null 2>&1; do
    ((SECONDS < deadline)) || {
      tail -40 "$log" >&2
      fail "$what did not start. Full log: $log"
    }
    sleep 0.5
  done
}

# --- Database -----------------------------------------------------------------
# Throwaway values: they only ever protect the copy this script deletes. The
# Stripe key is not one, it lets the module load and any call to Stripe fails.
# The webhook secret signs the messages payment.spec.ts sends in Stripe's place.
secret() { node -p 'require("node:crypto").randomBytes(32).toString("hex")'; }
export INTERNAL_API_SECRET CRON_SECRET STRIPE_SECRET_KEY=sk_test_verify NEXT_PUBLIC_APP_URL=$VERIFY_URL
INTERNAL_API_SECRET=$(secret)
CRON_SECRET=$(secret)
export STRIPE_PRICE_PRO=price_verify_pro STRIPE_PRICE_PREMIUM=price_verify_premium STRIPE_WEBHOOK_SECRET
STRIPE_WEBHOOK_SECRET=$(secret)
unset CONVEX_DEPLOY_KEY CONVEX_DEPLOYMENT ANTHROPIC_API_KEY
CONVEX_LOG="$VERIFY_OUT/convex.log"

mkdir -p .convex && touch "$MARKER"
npx convex init >"$CONVEX_LOG" 2>&1 </dev/null || { cat "$CONVEX_LOG" >&2; fail "Convex could not start locally."; }
grep -q '^CONVEX_DEPLOYMENT=anonymous:' .env.local || fail "Convex did not pick a local database. Stopped."
cat >"$VERIFY_OUT/convex.env" <<ENV
SITE_URL=$VERIFY_URL
BETTER_AUTH_SECRET=$(secret)
INTERNAL_API_SECRET=$INTERNAL_API_SECRET
CRON_SECRET=$CRON_SECRET
GOOGLE_CLIENT_ID=verify
GOOGLE_CLIENT_SECRET=verify
ENV
npx convex env set --from-file "$VERIFY_OUT/convex.env" >>"$CONVEX_LOG" 2>&1 </dev/null
npx convex dev --tail-logs always >>"$CONVEX_LOG" 2>&1 </dev/null &
JOBS+=($!)
wait_for "Convex" "$CONVEX_LOG" 90 grep -q "functions ready" "$CONVEX_LOG"

VERIFY_CONVEX=$(sed -n 's/^NEXT_PUBLIC_CONVEX_URL=//p' .env.local)
export VERIFY_CONVEX

node scripts/verify/render-emails.mjs "$VERIFY_OUT/emails"
node scripts/verify/seed.mjs "$VERIFY_OUT/seed"
for file in "$VERIFY_OUT"/seed/*.jsonl; do
  npx convex import --table "$(basename "$file" .jsonl)" --replace --yes "$file" >>"$CONVEX_LOG" 2>&1 </dev/null
done

# --- App ----------------------------------------------------------------------
pnpm exec next dev --hostname localhost --port "$PORT" >"$VERIFY_OUT/next.log" 2>&1 </dev/null &
JOBS+=($!)
wait_for "Next.js" "$VERIFY_OUT/next.log" 120 curl -fsS -o /dev/null "$VERIFY_URL/privacy"
# Creates the key that signs the sessions. On an empty database, two sign-ups at
# the same instant would each make their own, and one of them would be refused.
curl -fsS -o /dev/null "$VERIFY_URL/api/auth/convex/jwks"
# Where a sign-up lands, compiled now: under a full check the first compile takes
# over 30 s, which would be charged to whichever check signs up first.
for path in / /onboarding; do
  curl -fsS -o /dev/null --max-time 120 "$VERIFY_URL$path" ||
    { tail -40 "$VERIFY_OUT/next.log" >&2; fail "$path did not load. Full log: $VERIFY_OUT/next.log"; }
done
echo "App ready after ${SECONDS}s: $VERIFY_URL"
if [[ "$MODE" == serve ]]; then
  # What the browser checks read from the environment, to run one of them by hand:
  #   source <this file> && pnpm exec playwright test --config=playwright.verify.config.ts -g "sign up"
  export -p | grep -E ' (VERIFY_[A-Z]+|INTERNAL_API_SECRET|CRON_SECRET|STRIPE_WEBHOOK_SECRET|STRIPE_PRICE_PRO)=' >"$VERIFY_OUT/env.sh"
  echo "Environment for a single check: $VERIFY_OUT/env.sh. Stop with Ctrl+C or kill $$."
  wait
fi

# --- Checks -------------------------------------------------------------------
FAILED=()
check() { # check <name> <command>
  local name=$1 start=$SECONDS
  shift
  if "$@" >"$VERIFY_OUT/$name.log" 2>&1; then
    echo "✓ $name ($((SECONDS - start))s)"
  else
    echo "✗ $name ($((SECONDS - start))s): $VERIFY_OUT/$name.log"
    return 1
  fi
}
PROJECTS=(--project=desktop-en --project=phone-fr)
[[ "$MODE" == quick ]] || PROJECTS=()
browser() { pnpm exec playwright test --config=playwright.verify.config.ts ${PROJECTS[@]+"${PROJECTS[@]}"}; }

PENDING=()
run() { # at once when there is room, one after the other when there is not
  if $ROOMY; then
    check "$@" &
    PENDING+=("$1:$!")
  else
    check "$@" || FAILED+=("$1")
  fi
}
run browser browser
if [[ "$MODE" == full ]]; then
  $ROOMY || { stop && JOBS=(); } # the rest does not need the app: give its memory back
  run types pnpm exec tsc --noEmit
  run lint pnpm lint --max-warnings 0
  run tests pnpm test
fi
for job in ${PENDING[@]+"${PENDING[@]}"}; do
  wait "${job#*:}" || FAILED+=("${job%%:*}")
done
# Six more browsers: on their own, or the other checks run out of time.
[[ "$MODE" != full ]] || check stories pnpm test:stories || FAILED+=(stories)

echo "Captures, exports and logs: $VERIFY_OUT"
((${#FAILED[@]} == 0)) || {
  [[ " ${FAILED[*]} " != *" browser "* ]] || grep -E "^\s+[0-9]+\) |✘|[0-9]+ (passed|failed)" "$VERIFY_OUT/browser.log" >&2
  fail "Failed: ${FAILED[*]}"
}
echo "✓ $MODE check passed in ${SECONDS}s"
