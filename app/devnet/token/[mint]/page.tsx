import type { Metadata } from 'next';
import { DevnetTokenChart } from '@/components/DevnetTokenChart';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ mint: string }>;
}): Promise<Metadata> {
  const { mint } = await params;
  return {
    title: 'Devnet token chart',
    description: 'Read-only Solana Devnet token and Meteora DBC trade history.',
    alternates: { canonical: `/devnet/token/${encodeURIComponent(mint)}` },
    ...createWelpSocialMetadata({
      title: "Devnet token chart",
      description: "Read-only Solana Devnet token and Meteora DBC trade history.",
      path: `/devnet/token/${encodeURIComponent(mint)}`,
    }),
    robots: { index: false, follow: false },
  };
}
export const dynamic = 'force-dynamic';

export default async function DevnetTokenPage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  const { mint } = await params;
  return <DevnetTokenChart mint={mint} />;
}
