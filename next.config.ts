import type { NextConfig } from 'next';

const retiredRoutes = [
  '/dashboard',
  '/markets',
  '/signals',
  '/swap',
  '/profile',
  '/settings',
  '/automation',
  '/agent',
  '/autonomous',
  '/agent-monitor',
  '/vault',
  '/strategy-marketplace',
  '/history',
  '/activity-logs',
  '/governance',
  '/risk-dashboard',
  '/api-keys',
  '/referral',
  '/token-explorer',
  '/support',
  '/leaderboard',
  '/activity',
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { root: process.cwd() },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Content-Security-Policy', value: "base-uri 'self'; object-src 'none'; frame-ancestors 'none'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    }];
  },
  async redirects() {
    return retiredRoutes.map((source) => ({
      source,
      destination:
        source === '/markets' || source === '/signals' || source === '/token-explorer' || source === '/leaderboard'
          ? '/coins'
          : source === '/profile' || source === '/activity'
            ? '/portfolio'
            : '/',
      permanent: true,
    }));
  },
};

export default nextConfig;
