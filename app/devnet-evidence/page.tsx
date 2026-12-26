import type { Metadata } from 'next';
import { DevnetEvidencePage } from '@/components/DevnetEvidencePage';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Devnet test records',
  description: 'Public, independently grouped records for completed WELP UP Solana Devnet launch tests.',
  alternates: { canonical: 'https://welpup.fun/devnet-evidence' },
  ...createWelpSocialMetadata({
    title: "Devnet test records",
    description: "Public, independently grouped records for completed WELP UP Solana Devnet launch tests.",
    path: '/devnet-evidence',
  }),
};

export default function DevnetEvidenceRoute() {
  return <DevnetEvidencePage />;
}
