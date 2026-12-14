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
