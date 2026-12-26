import type { Metadata } from 'next';
import { LaunchpadTradeDesk } from '@/components/LaunchpadTradeDesk';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'WELP trade terminal',
  description: 'Inspect verified WELP launches and parsed on-chain activity. Mainnet DBC buys and sells use live quotes, simulation and wallet-approved order submission.',
  alternates: { canonical: '/trade' },
  ...createWelpSocialMetadata({
    title: "WELP trade terminal",
    description: "Inspect verified WELP launches and parsed on-chain activity. Mainnet DBC buys and sells use live quotes, simulation and wallet-approved order submission.",
    path: '/trade',
  }),
};

export const dynamic = 'force-dynamic';

export default async function TradePage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string }>;
}) {
  const { mint } = await searchParams;
  return <LaunchpadTradeDesk initialMint={mint ?? ''} />;
}
