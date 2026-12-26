import type { Metadata } from 'next';
import { LaunchpadDiscoveryTerminal } from '@/components/LaunchpadDiscoveryTerminal';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Discover verified Solana launches',
  description: 'Explore on-chain Meteora DBC pools, follow graduation progress and open token details from WELP UP’s verified launchpad directory.',
  alternates: { canonical: '/' },
  ...createWelpSocialMetadata({
    title: "Discover verified Solana launches",
    description: "Explore on-chain Meteora DBC pools, follow graduation progress and open token details from WELP UP’s verified launchpad directory.",
    path: '/',
  }),
};

export const dynamic = 'force-dynamic';

export default function Home() {
  return <LaunchpadDiscoveryTerminal />;
}
