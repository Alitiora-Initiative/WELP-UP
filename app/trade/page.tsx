import { LaunchpadTradeDesk } from '@/components/LaunchpadTradeDesk';

export const dynamic = 'force-dynamic';

export default async function TradePage({
  searchParams,
}: {
  searchParams: Promise<{ mint?: string }>;
}) {
  const { mint } = await searchParams;
  return <LaunchpadTradeDesk initialMint={mint ?? ''} />;
}
