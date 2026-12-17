import type { Metadata } from 'next';
import { LaunchpadRewards } from '@/components/LaunchpadRewards';

export const metadata: Metadata = {
  title: 'Creator and partner fees',
  description: 'Inspect accrued Meteora DBC creator, partner and protocol fee telemetry. Mainnet fee-claim transactions are not enabled.',
  alternates: { canonical: '/rewards' },
};

export const dynamic = 'force-dynamic';

export default function RewardsPage() {
  return <LaunchpadRewards />;
}
