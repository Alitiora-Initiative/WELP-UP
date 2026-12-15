import type { Metadata } from 'next';
import { DevnetEvidencePage } from '@/components/DevnetEvidencePage';

export const metadata: Metadata = {
  title: 'Devnet test records',
  description: 'Public, independently grouped records for completed WELP UP Solana Devnet launch tests.',
  alternates: { canonical: 'https://welpup.fun/devnet-evidence' },
};

export default function DevnetEvidenceRoute() {
  return <DevnetEvidencePage />;
}
