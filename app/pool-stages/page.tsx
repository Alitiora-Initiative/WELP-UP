import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pool stages',
  description: 'Explore verified WELP Solana DBC pools by discovery, graduation progress and separately verified DAMM v2 migration stage.',
  alternates: { canonical: '/pool-stages' },
};

export default function PoolStagesPage() {
  return <LaunchpadDiscoveryTerminal stages />;
}
