import Link from 'next/link';
import { CheckCircle2, CircleAlert, LockKeyhole, ShieldCheck, Wallet, ArrowRight } from 'lucide-react';
import { ACTIVE_CLUSTER, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

const controls = [
  { value: 'Wallet signature', title: 'No server custody', detail: 'Create, swap, claim and migration transactions are built with the Meteora SDK, simulated before the wallet prompt, and signed by the connected Wallet Standard or Trust Wallet account. WELP does not hold a user private key.' },
  { value: 'Devnet', title: 'Active Stage 1 network', detail: 'The application is configured to Devnet. A Mainnet PoolConfig address is not active merely because the Rewards page has an admin card.' },
  { value: '35 SOL', title: 'DBC graduation threshold', detail: 'Migration is determined from the real on-chain quote reserve and configured threshold. This is not a price guarantee, fundraising target or personal deposit requirement.' },
  { value: 'Unverified until decoded', title: 'DAMM v2 LP state', detail: 'A DBC migrated flag alone is not proof of locked liquidity. WELP checks DAMM v2 Position data, permanent/unlocked/vested amounts and position-NFT custody before showing a verified lock.' },
  { value: 'No mock data', title: 'Live account evidence', detail: 'Missing configs, RPC failures, missing trades and empty candle intervals stay empty or unavailable. A token image, metadata URI or UI card is not proof of a live pool.' },
  { value: 'Human approval', title: 'One transaction at a time', detail: 'A scan or earlier signature never authorizes future trades. The wallet user reviews each transaction prompt and is responsible for the amounts, slippage and network.' },
];

export function SafetyPage() {
  return (
    <main className="terminal-page feature-page safety-page safety-page-rebuild">
      <section className="welcome-row">
        <div>
          <p className="eyebrow"><ShieldCheck size={14} /> STAGE 1 / CURRENT SAFETY BOUNDARIES</p>
          <h1>Know the <em>guardrails.</em></h1>
          <p className="welcome-copy">WELP reads public Solana state and prepares transactions for an explicit wallet signature. The connected wallet remains the authority.</p>
        </div>
        <div className="date-pill"><span className="date-dot" /> {ACTIVE_CLUSTER.toUpperCase()}</div>
      </section>
      <div className="mainnet-banner safety-risk-banner">
        <CircleAlert size={18} />
        <div><strong>Digital assets can lose all value.</strong><span>Token screens, prices, audit checks, liquidity and lock indicators do not guarantee safety, execution, an exit or a return. Review every wallet prompt.</span></div>
      </div>
      <section className="safety-detail-grid" aria-label="Current launchpad controls">
        {controls.map((rule) => <article className="panel safety-detail-card" key={rule.title}><span className="safety-detail-value">{rule.value}</span><h2>{rule.title}</h2><p>{rule.detail}</p></article>)}
      </section>
      <section className="panel safety-mode-card">
        <div className="safety-mode-heading"><span className="safety-icon"><LockKeyhole size={18} /></span><div><p className="eyebrow">TRANSACTION FLOW</p><h2>Build → simulate → review → sign → confirm</h2></div></div>
        <p>WELP does not ask for a seed phrase or server-side private key. Before a wallet prompt, the exact SDK transaction is simulated against the active cluster. A success state is shown only after confirmation and an on-chain re-read.</p>
        <div className="safety-mode-foot"><span><CheckCircle2 size={14} /> User-controlled wallet signing</span><span><CircleAlert size={14} /> No unattended trading</span></div>
      </section>
      <section className="home-vault-card safety-vault-card">
        <span className="home-vault-icon"><Wallet size={19} /></span>
        <div><p className="eyebrow">PARTNER AUTHORITY / PUBLIC ADDRESS</p><h2>Configured fee-claimer address</h2><p>{PARTNER_FEE_CLAIMER}. This public address is not a private key and does not enable anyone else to sign claims.</p></div>
        <Link className="home-vault-link" href="/rewards">Open Rewards <ArrowRight size={14} /></Link>
      </section>
      <div className="home-minimum-note"><CircleAlert size={16} /><span>Quotes, market data, token risk screens and on-chain locks can be incomplete or change after a transaction.</span><Link href="/terms">Read Terms</Link></div>
      <footer className="footer"><span>WELP UP · Safety information</span><span>Active cluster: {ACTIVE_CLUSTER}</span><Link href="/docs">Documentation</Link></footer>
    </main>
  );
}