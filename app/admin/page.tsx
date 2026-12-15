import type { Metadata } from 'next';
import { MainnetConfigApproval } from '@/components/MainnetConfigApproval';
import '@/components/launchpad-rewards.css';

export const metadata: Metadata = {
  title: 'Partner administration',
  description: 'Wallet-gated setup for WELP Mainnet PoolConfig accounts.',
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <main className="terminal-page wl-admin-page">
      <header className="wl-admin-page-heading">
        <div className="wl-admin-eyebrow">PARTNER WALLET · MAINNET CONFIG</div>
        <h1>WELP <span>administration.</span></h1>
        <p>Mainnet PoolConfig setup is a separate, wallet-signed operation. Controls remain gated to the configured partner fee-claimer address; no token launch or migration is performed here.</p>
      </header>
      <MainnetConfigApproval />
    </main>
  );
}
