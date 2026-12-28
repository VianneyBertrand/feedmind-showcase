/**
 * Normalizes the `/summary/[token]` route parameter.
 *
 * Next.js does not hand a page's two entry points the same string. The signed
 * token separates payload from signature with a `:`, and while `generateMetadata`
 * received `videoId:hmac`, the page component received `videoId%3Ahmac` — the
 * separator still percent-encoded. `verifySummaryToken` splits on the last colon,
 * found none, and returned null, so `notFound()` fired on every digest "Read the
 * summary" link even though the metadata pass had just resolved the same video.
 *
 * Decoding is a no-op on an already-decoded token, so this holds whichever form
 * the runtime delivers. A malformed escape falls back to the raw string: a
 * stranger typing a stray `%` into the URL deserves the 404 the verifier will
 * produce, not the 500 that `decodeURIComponent` would throw.
 */
export function decodeRouteToken(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    // Malformed escape: the verifier rejects the raw string with a 404 (see above).
    return raw;
  }
}
