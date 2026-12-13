import Link from 'next/link';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { ACTIVE_CLUSTER, DEVNET_DBC_CONFIG, MAINNET_DBC_CONFIG, METEORA_DBC_PROGRAM_ID, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

export const metadata = {
  title: 'WELP UP Technical Whitepaper',
  description: 'Stage 1 design for the non-custodial Meteora DBC and DAMM v2 launchpad.',
};

const chapters = [
  ['01', 'Abstract', 'A non-custodial Solana launchpad and token-trading terminal using Meteora DBC and DAMM v2.'],
  ['02', 'Protocol architecture', 'The deployed Meteora DBC program, DAMM v2 migration and Solana account model.'],
  ['03', 'Launch economics', '35 SOL quote-reserve threshold, creation-fee allocation and exponential fee schedule.'],
  ['04', 'Wallet signing', 'Meteora SDK transaction building, simulation and connected-wallet approval.'],
  ['05', 'Market data', 'Pool state, Q64.64 prices, live trades, supply-based FDV and OHLCV candles.'],
  ['06', 'Graduation and LP verification', 'DAMM v2 Position accounts, liquidity fields and position-NFT custody.'],
  ['07', 'Mainnet activation', 'Partner-only createConfig2 flow and live rent/transaction-fee estimate.'],
  ['08', 'Risk and certification', 'Real Devnet receipts, external faucet availability and irreversible transaction risk.'],
];

const values = [
  ['Program', METEORA_DBC_PROGRAM_ID],
  ['Active cluster', ACTIVE_CLUSTER.toUpperCase()],
  ['Devnet PoolConfig', DEVNET_DBC_CONFIG || 'Empty — awaiting live verified creation'],
  ['Mainnet PoolConfig', MAINNET_DBC_CONFIG || 'Empty — founder initializes from /rewards'],
  ['Partner fee claimer', PARTNER_FEE_CLAIMER],
];

export default function WhitepaperPage() {
  return (
    <main className="terminal-page editorial-page whitepaper-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> WELP UP / TECHNICAL PAPER</div>
          <div className="editorial-meta"><span>STAGE 1</span><span>13 DECEMBER 2026</span><span>SOLANA / METEORA</span></div>
          <h1>WELP UP<span>!</span></h1>
          <p className="editorial-deck">A non-custodial Solana launchpad using Meteora Dynamic Bonding Curve and DAMM v2, with on-chain state as the source of truth.</p>
        </header>
        <section className="editorial-notice" aria-label="Current product status">
          <div className="editorial-notice-icon"><ShieldCheck size={18} /></div>
          <div><strong>Current network state</strong><p>WELP is configured for {ACTIVE_CLUSTER.toUpperCase()}. Devnet PoolConfig: {DEVNET_DBC_CONFIG || 'not yet verified'}. Mainnet PoolConfig: {MAINNET_DBC_CONFIG || 'intentionally empty until partner initialization'}. No address or transaction is invented to fill an empty state.</p></div>
        </section>
        <section className="editorial-section">
          <span className="editorial-section-number">SYSTEM / VERIFIED DESIGN TARGETS</span>
          <h2>Protocol configuration</h2>
          <div className="editorial-detail-list">
            {values.map(([label, value]) => <div key={label}><strong>{label}</strong><p>{value}</p></div>)}
            <div><strong>Curve and fees</strong><p>35 SOL quote-reserve graduation threshold · 0.01 SOL pool-creation fee (0.009 partner / 0.001 protocol) · 20% opening fee, reduction factor 247 over 120 one-slot periods, approximately 0.9945% at the end · QuoteToken collection · 50/50 creator/partner split of the fee share · intended 50/50 permanent LP allocation.</p></div>
          </div>
        </section>
        <section className="editorial-section editorial-contents">
          <div className="editorial-section-heading"><div><span className="editorial-section-number">CONTENTS</span><h2>Read the design</h2></div><span className="editorial-muted">8 sections</span></div>
          <div className="editorial-chapter-list">
            {chapters.map(([number, title, summary]) => <a className="editorial-chapter" href={'#chapter-' + number} key={number}><span>{number}</span><span><strong>{title}</strong><small>{summary}</small></span><span className="editorial-chapter-arrow">↗</span></a>)}
          </div>
        </section>
        <section className="editorial-section" id="chapter-01"><span className="editorial-section-number">01 / ABSTRACT</span><h2>Launch on-chain. Inspect the state.</h2><p>WELP UP is a wallet-controlled interface for discovering Meteora DBC pools, preparing token metadata, reading on-chain price/reserve/fee data and preparing user-approved transactions. Stage 1 uses deployed third-party Meteora programs; it does not deploy a custom WELP Rust bonding-curve program.</p></section>
        <section className="editorial-section" id="chapter-02"><span className="editorial-section-number">02 / PROTOCOL ARCHITECTURE</span><h2>Curve first, DAMM v2 after graduation.</h2><p>Before graduation, DBC VirtualPool state and \`swapQuote2\` / \`swap2\` drive curve quotes and swaps. At graduation, the DBC pool can migrate into Meteora DAMM v2. The graduated pool must be derived from the on-chain migration config and verified before a DAMM swap is prepared.</p><p>The configured DBC program is <code>{METEORA_DBC_PROGRAM_ID}</code>. Quote is native SOL / WSOL. See the <Link href="/docs">maintained integration docs</Link> for the current account layout and SDK boundaries.</p></section>
        <section className="editorial-section" id="chapter-03"><span className="editorial-section-number">03 / LAUNCH ECONOMICS</span><h2>Configured numbers are not deployment proof.</h2><p>Stage 1 targets a one-billion supply SPL token with six decimals and a 35 SOL quote reserve migration threshold. The 0.01 SOL creation fee uses the DBC program&apos;s 90/10 partner/protocol allocation. The exponential scheduler starts at 20%, approaches approximately 0.9945% after 120 one-slot periods with factor 247, and collects fees in QuoteToken. Creator and partner receive a 50/50 allocation of their applicable fee share. The final on-chain PoolConfig is authoritative.</p></section>
        <section className="editorial-section" id="chapter-04"><span className="editorial-section-number">04 / WALLET SIGNING</span><h2>The user wallet approves every write.</h2><p>The client builds each DBC or DAMM v2 transaction, sets its fee payer and fresh blockhash, partially signs only required ephemeral accounts, simulates the exact message on the selected cluster, and asks the connected Wallet Standard or Trust Wallet provider to sign. The transaction is not reported as successful until confirmation and account read-back. WELP stores no wallet private key and requires no \`PARTNER_PRIVATE_KEY\`.</p></section>
        <section className="editorial-section" id="chapter-05"><span className="editorial-section-number">05 / MARKET DATA</span><h2>Observed data, not generated activity.</h2><p>Spot price comes from DBC Q64.64 price state; supply-based valuation is FDV, not circulating market cap. Trade history and candles are derived from successful parsed transactions and actual DBC vault token-balance deltas. Empty histories are shown as empty.</p></section>
        <section className="editorial-section" id="chapter-06"><span className="editorial-section-number">06 / GRADUATION AND LP VERIFICATION</span><h2>Migration is not a lock.</h2><p>WELP decodes DAMM v2 Position accounts and checks permanent-locked, unlocked and vested liquidity values plus each position&apos;s canonical NFT custody account. Missing evidence or inconsistent account state remains unverified; a DBC migrated flag is never sufficient by itself.</p></section>
        <section className="editorial-section" id="chapter-07"><span className="editorial-section-number">07 / MAINNET ACTIVATION</span><h2>Partner-only config creation.</h2><p>While \`MAINNET_DBC_CONFIG\` is empty, /rewards displays the admin config card only to the connected \`{PARTNER_FEE_CLAIMER}\` address. The card builds and simulates Meteora \`createConfig2\`, obtains live rent and fee estimates from Mainnet RPC, then asks Trust Wallet or Wallet Standard for the signature. Planning reserve is about 0.008185 SOL rent + 0.005 SOL gas reserve (about 0.013185 SOL; approximately US$0.86 with headroom). The verified public address must still be copied to source and deployed; this does not change the Devnet default.</p></section>
        <section className="editorial-section" id="chapter-08"><span className="editorial-section-number">08 / RISK AND CERTIFICATION</span><h2>Live receipts determine certification.</h2><p>The Devnet E2E test uses an ephemeral in-memory payer, creates a real pool and atomic first buy, performs buy/sell swaps, verifies APIs and candles, claims creator/partner fees under an isolated test config, and checks migration readiness. If the faucet prevents funding, the actual error is recorded and the lifecycle is not certified. Solana writes are irreversible after confirmation; users can lose all assets.</p><div className="editorial-bottom-actions"><Link href="/safety" className="primary-action">Read safety rules <ArrowUpRight size={14} /></Link><Link href="/terms" className="home-outline-action">Read Terms <ArrowUpRight size={14} /></Link></div></section>
        <footer className="editorial-document-footer">WELP UP · Alitiora Initiative · Stage 1 technical document · 13 December 2026</footer>
      </article>
    </main>
  );
}