import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';

export const metadata: Metadata = {
  title: 'Discover WELP coins',
  description: 'Search WELP UP launches from the verified Meteora DBC pool directory. Listings and pool state are sourced from Solana, not mock data.',
  alternates: { canonical: '/coins' },
};

export const dynamic = 'force-dynamic';

export default function CoinsPage() {
  return <LaunchpadDiscoveryTerminal directory />;
}
