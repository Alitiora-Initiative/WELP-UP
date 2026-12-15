import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';

export const metadata: Metadata = {
  title: 'Liquidity and locks',
  description: 'Inspect live WELP-UP bonding-curve progress, confirmed migrations and independently verified liquidity-lock evidence.',
  alternates: { canonical: 'https://welpup.fun/liquidity' },
};

export default function LiquidityPage() {
  return <LaunchpadDiscoveryTerminal liquidity />;
}
