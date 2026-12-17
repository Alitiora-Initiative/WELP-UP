import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';

export const metadata: Metadata = {
  title: 'Discover verified Solana launches',
  description: 'Explore on-chain Meteora DBC pools, follow graduation progress and open token details from WELP UP’s verified launchpad directory.',
  alternates: { canonical: '/' },
};

export const dynamic = 'force-dynamic';

export default function Home() {
  return <LaunchpadDiscoveryTerminal />;
}
