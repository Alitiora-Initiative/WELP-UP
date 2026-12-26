import type { Metadata } from 'next';
import { SafetyPage } from '@/components/SafetyPage';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Safety and transaction boundaries',
  description: 'Understand WELP UP wallet signing, creator-owned launches, read-only pool discovery and the separate release gates for swaps, claims and migration.',
  alternates: { canonical: '/safety' },
  ...createWelpSocialMetadata({
    title: "Safety and transaction boundaries",
    description: "Understand WELP UP wallet signing, creator-owned launches, read-only pool discovery and the separate release gates for swaps, claims and migration.",
    path: '/safety',
  }),
};

export default function SafetyRoute() {
  return <SafetyPage />;
}
