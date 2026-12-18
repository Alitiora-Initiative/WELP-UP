import type { Metadata } from 'next';
import { LaunchpadTradeDesk } from '@/components/LaunchpadTradeDesk';

export const metadata: Metadata = {
  title: 'WELP trade terminal',
  description: 'Inspect verified WELP launches and parsed on-chain activity. Mainnet DBC buys and sells use live quotes, simulation and wallet-approved order submission.',
  alternates: { canonical: '/trade' },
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
