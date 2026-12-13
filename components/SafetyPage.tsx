import Link from 'next/link';
import { ArrowRight, Check, CircleAlert, LockKeyhole, ShieldCheck, Wallet } from 'lucide-react';

const currentRules = [
  { value: 'No WELP max', title: 'Manual Jupiter buy size', detail: 'The manual swap amount has no WELP per-buy upper cap. It remains constrained by wallet funds, raw u64 units, route liquidity and the checks below.' },
  { value: 'u64 + balance', title: 'Exact amount validation', detail: 'Amounts are converted to exact raw units. SOL buys require enough verified wallet SOL to cover the requested amount plus the 0.003 SOL network-fee reserve.' },
  { value: '50 bps', title: 'Dashboard slippage', detail: 'The current dashboard requests 50 basis points of slippage. The server validates against its configured execution-policy maximum.' },
  { value: '2.5%', title: 'Price-impact ceiling', detail: 'A Jupiter quote above 2.5% price impact is blocked by the current dashboard before wallet signing.' },
  { value: 'Webacy', title: 'Token-screen gate', detail: 'The order route requires Webacy to return a positive allow outcome. Unknown or blocked results do not produce a signable order.' },
  { value: '0–100', title: 'Market-quality score', detail: 'The versioned weighted model uses an 80-point eligibility floor. Watch means below the floor without a hard blocker; Blocked means a hard risk rule failed. Scores are filters, not profit probabilities or safety guarantees.' },
];

export function SafetyPage() {
  return (
    <main className="terminal-page feature-page safety-page safety-page-rebuild">
      <section className="welcome-row">
        <div>
          <p className="eyebrow"><ShieldCheck size={14} /> CURRENT LIMITS AND FUTURE CONTROLS</p>
          <h1>Know the <em>guardrails.</em></h1>
          <p className="welcome-copy">This page separates actual checks in the manual wallet-signed app from protocol features that are not yet live.</p>
        </div>
        <div className="date-pill"><span className="date-dot" /> NO AUTO-TRADING</div>
      </section>
      <div className="mainnet-banner safety-risk-banner">
        <CircleAlert size={18} />
        <div><strong>Digital assets carry substantial risk.</strong><span>Filters do not guarantee safety, liquidity, execution or an exit. You approve each supported swap in your connected wallet.</span></div>
      </div>
      <section className="safety-detail-grid" aria-label="Current trading controls">
        {currentRules.map((rule) => <article className="panel safety-detail-card" key={rule.title}><span className="safety-detail-value">{rule.value}</span><h2>{rule.title}</h2><p>{rule.detail}</p></article>)}
      </section>
      <section className="panel safety-mode-card">
        <div className="safety-mode-heading"><span className="safety-icon"><LockKeyhole size={18} /></span><div><p className="eyebrow">CURRENT EXECUTION MODEL</p><h2>One user signature per swap</h2></div></div>
        <p>WELP requests a Jupiter order only after input validation and configured risk/provider checks. The connected wallet signs the exact transaction. A market scan or earlier signature does not authorize later swaps.</p>
        <div className="safety-mode-foot"><span><Check size={14} /> Browser wallet signing</span><span><CircleAlert size={14} /> No autonomous exits or take-profit</span></div>
      </section>
      <section className="home-vault-card safety-vault-card">
        <span className="home-vault-icon"><Wallet size={19} /></span>
        <div><p className="eyebrow">VAULT SOURCE · NOT DEPLOYED</p><h2>Review the vault release gates</h2><p>Anchor vault source is not a verified production custody service. Do not deposit funds to sample program IDs or derived addresses.</p></div>
        <Link className="home-vault-link" href="/vault">Open Vault status <ArrowRight size={14} /></Link>
      </section>
      <div className="home-minimum-note"><CircleAlert size={16} /><span>A market score, price, quote or route cannot guarantee profit or successful execution.</span><Link href="/activity">View activity</Link></div>
      <footer className="footer"><span>WELP UP · Safety information</span><span>Updated 13 December 2026</span><Link href="/terms">Terms &amp; Conditions</Link></footer>
    </main>
  );
}
