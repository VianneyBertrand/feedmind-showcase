import 'server-only';

/**
 * The shared secret the trusted Next.js backend presents to Convex functions
 * that are `query`/`mutation` (public, because `fetchQuery`/`fetchMutation`
 * cannot call the `internal*` variants) but must never be callable from a
 * browser — the cache reads and writes, the tier and quota mutations.
 *
 * `server-only` makes importing this from a client component a build error, so
 * the secret cannot reach the bundle by accident.
 *
 * Returns '' when unset rather than throwing: the Convex side raises a
 * ConvexError with a precise message (`requireInternalSecret`), which is a
 * better failure than a generic crash here. Both sides must hold the same
 * value — see the INTERNAL_API_SECRET section in CLAUDE.md.
 */
export function internalSecret(): string {
  return process.env.INTERNAL_API_SECRET ?? '';
}
