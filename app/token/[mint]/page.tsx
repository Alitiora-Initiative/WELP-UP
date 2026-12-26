import type { Metadata } from 'next';
import { LaunchpadTokenWarRoom } from '@/components/LaunchpadTokenWarRoom';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ mint: string }>;
}): Promise<Metadata> {
  const { mint } = await params;
  const validBase58Mint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint);
  const shortMint = validBase58Mint ? `${mint.slice(0, 6)}…${mint.slice(-4)}` : 'token';

  return {
    title: `${shortMint} details`,
    description: 'Inspect verified WELP Meteora DBC pool state, on-chain activity, holders, fee telemetry and separately labelled read-only market context.',
    alternates: { canonical: `/token/${encodeURIComponent(mint)}` },
    ...createWelpSocialMetadata({
      title: `${shortMint} details`,
      description: "Inspect verified WELP Meteora DBC pool state, on-chain activity, holders, fee telemetry and separately labelled read-only market context.",
      path: `/token/${encodeURIComponent(mint)}`,
    }),
    robots: { index: false, follow: validBase58Mint },
  };
}

export const dynamic = 'force-dynamic';

export default async function TokenPage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  const { mint } = await params;
  return <LaunchpadTokenWarRoom mint={mint} />;
}
