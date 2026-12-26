import type { Metadata } from 'next';
import { LaunchpadCreateCoin } from '@/components/LaunchpadCreateCoin';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Launch a token',
  description: 'Prepare token identity and public IPFS metadata, choose Blitz or Titan, review live Mainnet costs and approve creator-owned Meteora DBC launch steps in your wallet.',
  alternates: { canonical: '/launch' },
  ...createWelpSocialMetadata({
    title: "Launch a token",
    description: "Prepare token identity and public IPFS metadata, choose Blitz or Titan, review live Mainnet costs and approve creator-owned Meteora DBC launch steps in your wallet.",
    path: '/launch',
  }),
};

export const dynamic = 'force-dynamic';

export default function LaunchPage() {
  return <LaunchpadCreateCoin />;
}
