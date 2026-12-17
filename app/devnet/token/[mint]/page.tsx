import type { Metadata } from 'next';
import { DevnetTokenChart } from '@/components/DevnetTokenChart';

export const metadata: Metadata = {
  title: 'Devnet token chart · WELP UP',
  description: 'Read-only Solana Devnet token and Meteora DBC trade history.',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function DevnetTokenPage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  const { mint } = await params;
  return <DevnetTokenChart mint={mint} />;
}
