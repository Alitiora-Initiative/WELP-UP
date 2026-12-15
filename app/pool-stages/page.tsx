import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pool stages',
  description: 'Explore verified Solana DBC pools by discovery, graduation progress and DAMM v2 migration stage.',
};

export default function PoolStagesPage() {
  return <LaunchpadDiscoveryTerminal stages />;
}
