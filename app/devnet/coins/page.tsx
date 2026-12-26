import type { Metadata } from 'next';
import { DevnetCoinDirectory } from '@/components/DevnetCoinDirectory';

export const metadata: Metadata = {
  title: 'Devnet coin charts · WELP UP',
  description: 'Live on-chain market data for certified WELP Solana Devnet test coins.',
  alternates: { canonical: '/devnet/coins' },
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default function DevnetCoinsPage() {
  return <DevnetCoinDirectory />;
}
