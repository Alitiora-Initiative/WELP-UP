import type { Metadata } from 'next';
import { LaunchpadSystemStatus } from '@/components/LaunchpadSystemStatus';

export const metadata: Metadata = {
  title: 'System status',
  description: 'Check WELP UP Mainnet RPC, verified Blitz and Titan configurations, metadata service and transaction release boundaries.',
  alternates: { canonical: '/system-status' },
};

export const dynamic = 'force-dynamic';

export default function SystemStatusPage() {
  return <LaunchpadSystemStatus />;
}
