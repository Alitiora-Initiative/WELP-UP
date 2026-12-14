import type { NextConfig } from 'next';

const retiredRoutes = [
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
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: {
    root: process.cwd(),
  },
  async redirects() {
    return retiredRoutes.map((source) => ({
      source,
      destination: source === '/markets' || source === '/signals' || source === '/token-explorer' ? '/coins' : '/',
      permanent: true,
    }));
  },
};

export default nextConfig;
