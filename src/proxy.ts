import { NextRequest, NextResponse } from 'next/server';

// Per-request nonce for CSP script-src. Lets us drop 'unsafe-inline' and
// 'unsafe-eval' from the policy, which unlocks an A+ on securityheaders.com
// and closes a class of XSS injection vectors.

function buildCsp(nonce: string): string {
  // Turbopack/HMR + React DevTools need 'unsafe-eval' and 'unsafe-inline' in dev.
  // Production keeps the strict nonce-based policy for an A+ on securityheaders.com.
  const isDev = process.env.NODE_ENV !== 'production';
  // Without an account, `npx convex dev` serves the database from this machine
  // (scripts/verify.sh runs that way). Development only.
  const localConvex = isDev ? 'http://127.0.0.1:* ws://127.0.0.1:*' : '';
  const scriptSrc = isDev
    ? `script-src 'self' 'unsafe-eval' 'unsafe-inline' http://localhost:3030 https://js.stripe.com https://*.sentry.io https://*.sentry-cdn.com`
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' https://js.stripe.com https://*.sentry.io https://*.sentry-cdn.com`;
  return [
    "default-src 'self'",
    scriptSrc,
    // Tailwind + Next inject inline styles we can't nonce cleanly.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://i.ytimg.com https://yt3.ggpht.com https://*.googleusercontent.com https://*.stripe.com",
    `connect-src 'self' ${isDev ? 'ws://localhost:3030 http://localhost:3030' : ''} ${localConvex} https://*.convex.cloud https://*.convex.site wss://*.convex.cloud https://api.anthropic.com https://api.stripe.com https://*.sentry.io https://*.youtube.com https://api.supadata.ai https://transcriptapi.com https://*.resend.com`,
    "frame-src 'self' https://js.stripe.com https://www.youtube.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export async function proxy(request: NextRequest) {
  // Storybook writes inline scripts it cannot stamp with a nonce. It exists on
  // branch previews only, which have no database and nothing to steal.
  if (process.env.VERCEL_ENV === 'preview' && request.nextUrl.pathname.startsWith('/storybook/')) {
    return NextResponse.next();
  }

  const isDev = process.env.NODE_ENV !== 'production';
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce);

  // Expose nonce to server components via request header so layout.tsx
  // can stamp it on inline <script> tags. Skipped in dev where CSP uses
  // 'unsafe-inline' — passing a nonce there triggers a hydration mismatch
  // because browsers zero out the DOM nonce attribute once the script runs.
  const requestHeaders = new Headers(request.headers);
  if (!isDev) {
    requestHeaders.set('x-nonce', nonce);
  }
  requestHeaders.set('content-security-policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('content-security-policy', csp);
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|api/auth|monitoring|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
