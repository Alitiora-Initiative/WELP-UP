import type { Metadata } from 'next';
import { LaunchpadRewards } from '@/components/LaunchpadRewards';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Creator and partner fees',
  description: 'Inspect Meteora DBC creator, partner and protocol fees. Verified WELP pool creators can claim eligible pre-graduation DBC trading fees; partner claims remain limited to the approved admin pilot.',
  alternates: { canonical: '/rewards' },
    ...createWelpSocialMetadata({
      title: "Creator and partner fees",
      description: "Inspect Meteora DBC creator, partner and protocol fees. Verified WELP pool creators can claim eligible pre-graduation DBC trading fees; partner claims remain limited to the approved admin pilot.",
      path: '/rewards',
    }),
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function RewardsPage() {
  return <LaunchpadRewards />;
}
