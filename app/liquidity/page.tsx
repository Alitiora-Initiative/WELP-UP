import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Liquidity and locks',
  description: 'Inspect live WELP-UP bonding-curve progress, confirmed migrations and independently verified liquidity-lock evidence.',
  alternates: { canonical: 'https://welpup.fun/liquidity' },
  ...createWelpSocialMetadata({
    title: "Liquidity and locks",
    description: "Inspect live WELP-UP bonding-curve progress, confirmed migrations and independently verified liquidity-lock evidence.",
    path: '/liquidity',
  }),
};

export default function LiquidityPage() {
  return <LaunchpadDiscoveryTerminal liquidity />;
}
