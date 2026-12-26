import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Discover WELP coins',
  description: 'Search WELP UP launches from the verified Meteora DBC pool directory. Listings and pool state are sourced from Solana, not mock data.',
  alternates: { canonical: '/coins' },
  ...createWelpSocialMetadata({
    title: "Discover WELP coins",
    description: "Search WELP UP launches from the verified Meteora DBC pool directory. Listings and pool state are sourced from Solana, not mock data.",
    path: '/coins',
  }),
};

export const dynamic = 'force-dynamic';

export default function CoinsPage() {
  return <LaunchpadDiscoveryTerminal directory />;
}
