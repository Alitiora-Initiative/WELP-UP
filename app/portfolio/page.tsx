import type { Metadata } from 'next';
import { LaunchpadPortfolio } from '@/components/LaunchpadPortfolio';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Wallet portfolio',
  description: 'View your connected wallet’s SOL and verified WELP launchpad token holdings. Wallet balances are read from Solana.',
  alternates: { canonical: '/portfolio' },
    ...createWelpSocialMetadata({
      title: "Wallet portfolio",
      description: "View your connected wallet’s SOL and verified WELP launchpad token holdings. Wallet balances are read from Solana.",
      path: '/portfolio',
    }),
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function PortfolioPage() {
  return <LaunchpadPortfolio />;
}
