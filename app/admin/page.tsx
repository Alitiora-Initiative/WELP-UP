import type { Metadata } from 'next';
import { MainnetConfigApproval } from '@/components/MainnetConfigApproval';
import '@/components/launchpad-rewards.css';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Partner administration',
  description: 'Read-only receipts and live verification for WELP’s finalized Mainnet Blitz and Titan partner PoolConfigs.',
  alternates: { canonical: '/admin' },
    ...createWelpSocialMetadata({
      title: "Partner administration",
      description: "Read-only receipts and live verification for WELP’s finalized Mainnet Blitz and Titan partner PoolConfigs.",
      path: '/admin',
    }),
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <main className="terminal-page wl-admin-page">
      <header className="wl-admin-page-heading">
        <div className="wl-admin-eyebrow">PARTNER WALLET · MAINNET CONFIG</div>
        <h1>WELP <span>administration.</span></h1>
        <p>Both shared partner-owned Mainnet PoolConfigs, Blitz and Titan, are finalized and permanently closed to repeat setup. This page is a read-only record of their receipts and live verification; no further partner setup transaction or wallet approval is available here.</p>
      </header>
      <MainnetConfigApproval />
    </main>
  );
}
