import { LaunchpadTokenWarRoom } from '@/components/LaunchpadTokenWarRoom';

export const dynamic = 'force-dynamic';

export default async function TokenPage({
  params,
}: {
  params: Promise<{ mint: string }>;
}) {
  const { mint } = await params;
  return <LaunchpadTokenWarRoom mint={mint} />;
}
