import Link from 'next/link';
import { ArrowUpRight, CircleHelp } from 'lucide-react';
import { ACTIVE_CLUSTER, DEVNET_DBC_CONFIG, MAINNET_DBC_CONFIG, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

export const metadata = {
  title: 'WELP UP FAQ',
  description: 'Frequently asked questions about WELP UP, Meteora DBC, wallet signing and Mainnet configuration.',
};

const questions = [
  ['What network does WELP use right now?', 'Stage 1 is configured for ' + ACTIVE_CLUSTER.toUpperCase() + '. The Devnet PoolConfig is ' + (DEVNET_DBC_CONFIG || 'not yet configured/verified') + '. The Mainnet PoolConfig is ' + (MAINNET_DBC_CONFIG || 'intentionally empty until the founder initializes it') + '.'],
  ['Does WELP deploy its own bonding-curve smart contract?', 'No. Stage 1 uses Meteora’s already-deployed Dynamic Bonding Curve program and DAMM v2. WELP does not deploy a custom Rust program for Stage 1.'],
  ['Does WELP need my seed phrase or private key?', 'No. WELP builds and simulates supported transactions and asks your connected Wallet Standard or Trust Wallet provider to sign. Never paste a recovery phrase or private key into WELP.'],
  ['Why is a pool not visible?', 'The selected cluster must have a verified DBC PoolConfig. Empty config values, RPC errors and invalid program accounts are displayed as unavailable; WELP does not create demo pools or fake market data.'],
  ['What happens before a wallet prompt?', 'The client validates the pool and input, builds the Meteora SDK transaction, adds a fresh blockhash, partially signs only required memory-only accounts, then simulates the exact transaction on the selected cluster. The wallet is prompted only after simulation succeeds.'],
  ['What is the graduation target?', 'The configured graduation trigger is 35 SOL of quote reserve in the DBC pool. This is a reserve threshold, not a guaranteed market cap, a fundraising target or an amount every creator must deposit.'],
  ['Does “migrated” mean LP is locked?', 'No. WELP only reports a verified lock after decoding DAMM v2 Position accounts, checking permanent/unlocked/vested liquidity and verifying the position-NFT custody account. Otherwise it displays unverified.'],
  ['How much does Mainnet config initialization cost?', 'The planning amount is approximately 0.008185 SOL rent plus a 0.005 SOL gas reserve, about 0.013185 SOL before fee variance. The roughly US$0.86 budget includes headroom; the Rewards card calculates the actual rent and transaction fee before you approve.'],
  ['Who can initialize the Mainnet DBC config?', 'Only the connected wallet matching ' + PARTNER_FEE_CLAIMER + ' sees the admin card, and only while MAINNET_DBC_CONFIG is empty. The founder signs the createConfig2 transaction in Trust Wallet or Wallet Standard.'],
  ['Do DBC trades stay on the curve after graduation?', 'No. The DBC swap builder refuses a migrated pool. After graduation WELP derives and validates the corresponding DAMM v2 pool before preparing a DAMM v2 swap.'],
];

export default function FaqPage() {
  return (
    <main className="terminal-page editorial-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><CircleHelp size={14} /> WELP UP / HELP</div>
          <h1>Frequently asked<br /><span>questions.</span></h1>
          <p className="editorial-deck">Clear answers about the current Meteora DBC launchpad, connected wallets and cluster state.</p>
        </header>
        <section className="editorial-section">
          <span className="editorial-section-number">HELP / STAGE 1</span>
          <div className="docs-gate-list">
            {questions.map(([question, answer]) => <article key={question}><div><strong>{question}</strong><p>{answer}</p></div></article>)}
          </div>
        </section>
        <div className="editorial-bottom-actions"><Link href="/docs" className="primary-action">Read technical documentation <ArrowUpRight size={14} /></Link><Link href="/terms" className="home-outline-action">Terms and disclosures <ArrowUpRight size={14} /></Link></div>
        <footer className="editorial-document-footer">WELP UP · Answers reflect the source configuration for {ACTIVE_CLUSTER.toUpperCase()}.</footer>
      </article>
    </main>
  );
}