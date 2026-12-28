import { withDesignmdLive } from 'designmd-live/next-config';
import { withSentryConfig } from '@sentry/nextjs';
import withBundleAnalyzer from '@next/bundle-analyzer';
import type { NextConfig } from 'next';

const bundleAnalyzer = withBundleAnalyzer({ enabled: process.env.ANALYZE === 'true' });

const securityHeaders = [
  {
    key: 'X-Frame-Options',
    value: 'DENY',
  },
  {
    key: 'X-Content-Type-Options',
    value: 'nosniff',
  },
  {
    key: 'Referrer-Policy',
    value: 'strict-origin-when-cross-origin',
  },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  // Content-Security-Policy is set per-request in src/middleware.ts so each
  // request gets a fresh nonce for script-src (unlocks A+ on securityheaders).
];

// Storybook is published on branch previews only (scripts/build.sh). Its window
// shows the components in a frame of the same site, which `DENY` would block.
const storybookHeaders =
  process.env.VERCEL_ENV === 'preview'
    ? [{ source: '/storybook/:path*', headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }] }]
    : [];

const nextConfig: NextConfig = {
  // `next dev` (16.5) réécrit AGENTS.md à chaque démarrage : un bloc de règles
  // (`agentRules`) et un bloc de rappels de mise à jour (`agentUpgrade`), deux
  // réglages indépendants. Les deux sont coupés, sinon lancer le serveur de dev
  // suffit à salir l'arbre de travail. Côté Convex : `aiFiles` dans convex.json.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Tree-shake barrel imports for heavy packages so only referenced
    // exports ship to the client. Gives meaningful savings on lucide
    // (icons used in 64 files) and framer-motion (landing route only).
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      '@radix-ui/react-icons',
      'react-markdown',
    ],
  },
  images: {
    // Hosts allowed for next/image optimization. CSP already permits these
    // for img-src; this enables the migration of remaining <img> tags to
    // next/image when we want avif/webp + automatic responsive sizing.
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com' },
      { protocol: 'https', hostname: 'yt3.ggpht.com' },
      { protocol: 'https', hostname: '**.googleusercontent.com' },
    ],
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Access-Control-Allow-Origin',
            value: 'https://feedmind.app',
          },
        ],
      },
      {
        source: '/summary/:token*',
        headers: [
          {
            key: 'X-Robots-Tag',
            value: 'noindex, nofollow',
          },
        ],
      },
      ...storybookHeaders,
      {
        // Le digest de la landing est la VRAIE template `emails/digest.tsx`,
        // servie ici et affichée dans une iframe. `X-Frame-Options: DENY`, posé
        // plus haut sur `/(.*)`, interdit le cadrage MÊME en même origine — et
        // la CSP `frame-src 'self'` ne peut rien y rattraper, XFO tranche en
        // premier. Sans cette exception le cadre reste blanc pour tout le monde.
        // `SAMEORIGIN` garde le blocage pour tout site tiers.
        source: '/landing/digest-preview',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/prototype',
        destination: '/',
        permanent: false,
      },
    ];
  },
};
export default withDesignmdLive(withSentryConfig(bundleAnalyzer(nextConfig), {
  // For all available options, see:
  // https://www.npmjs.com/package/@sentry/webpack-plugin#options

  org: 'feedmind',

  project: 'javascript-nextjs',

  // Only print logs for uploading source maps in CI
  silent: !process.env.CI,

  // For all available options, see:
  // https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/

  // Upload a larger set of source maps for prettier stack traces (increases build time)
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to circumvent ad-blockers.
  // This can increase your server load as well as your hosting bill.
  // Note: Check that the configured route will not match with your Next.js middleware, otherwise reporting of client-
  // side errors will fail.
  tunnelRoute: '/monitoring',

  webpack: {
    // Enables automatic instrumentation of Vercel Cron Monitors. (Does not yet work with App Router route handlers.)
    // See the following for more information:
    // https://docs.sentry.io/product/crons/
    // https://vercel.com/docs/cron-jobs
    automaticVercelMonitors: true,

    // Tree-shaking options for reducing bundle size
    treeshake: {
      // Automatically tree-shake Sentry logger statements to reduce bundle size
      removeDebugLogging: true,
    },
  },
}));