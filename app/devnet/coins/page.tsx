import type { Metadata } from 'next';
import { DevnetCoinDirectory } from '@/components/DevnetCoinDirectory';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Devnet coin charts · WELP UP',
  description: 'Live on-chain market data for certified WELP Solana Devnet test coins.',
  alternates: { canonical: '/devnet/coins' },
    ...createWelpSocialMetadata({
      title: "Devnet coin charts · WELP UP",
      description: "Live on-chain market data for certified WELP Solana Devnet test coins.",
      path: '/devnet/coins',
    }),
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default function DevnetCoinsPage() {
  return <DevnetCoinDirectory />;
}
