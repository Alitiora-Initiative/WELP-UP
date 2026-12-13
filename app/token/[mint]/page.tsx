import { LaunchpadTokenWarRoom } from '@/components/LaunchpadTokenWarRoom';

export const dynamic = 'force-dynamic';

export default async function TokenPage({
  params,
  searchParams,
}: {
  params: Promise<{ mint: string }>;
  searchParams: Promise<{ buy?: string }>;
}) {
  const [{ mint }, query] = await Promise.all([params, searchParams]);
  const requestedBuy = query.buy ?? '';
  const initialBuy = ['0.1', '0.25', '0.5', '1.0'].includes(requestedBuy)
    ? requestedBuy
    : '0.1';
  return <LaunchpadTokenWarRoom mint={mint} initialBuy={initialBuy} />;
}
