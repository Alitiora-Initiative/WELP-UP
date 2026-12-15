import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export const metadata = {
  title: 'WELP UP Whitepaper',
  description: 'Technical design, on-chain data boundaries and release status of the WELP UP Meteora DBC launchpad.',
};

const chapters = [
  ['01', 'Abstract', 'A non-custodial Solana launchpad using Meteora DBC and DAMM v2 migration telemetry.'],
  ['02', 'Non-custodial architecture', 'Connected-wallet authority, public on-chain reads, no database and no server-side signing keys.'],
  ['03', 'On-chain data model', 'PoolConfig validation, VirtualPool reserves, Q64.64 prices, mint supply, parsed trades and accrued fee state.'],
  ['04', 'Creator metadata', 'Image validation, short-lived Pinata signed uploads and Metaplex-style IPFS metadata.'],
  ['05', 'Target economics', 'The proposed 18/128.5243 SOL virtual FDV profile, 35 SOL quote migration threshold and fee schedule.'],
  ['06', 'Graduation and liquidity', 'DAMM v2 migration state is distinct from verified permanent LP locking.'],
  ['07', 'Transaction release gates', 'Why create, swap, claim and migration signing are disabled until security and Devnet validation.'],
  ['08', 'Risks', 'Smart-contract, liquidity, token, RPC, wallet and irreversible transaction risks.'],
];

export default function WhitepaperPage() {
  return (
    <main className="terminal-page editorial-page whitepaper-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> OFFICIAL TECHNICAL PUBLICATION</div>
          <div className="editorial-meta"><span>VERSION 2.0</span><span>14 DECEMBER 2026</span><span>SOLANA / METEORA</span></div>
          <h1>WELP UP<span>!</span></h1>
          <p className="editorial-deck">A non-custodial Solana launchpad interface built around Meteora Dynamic Bonding Curve state and staged DAMM v2 verification.</p>
        </header>

        <section className="editorial-notice" aria-label="Current product status">
          <div className="editorial-notice-icon"><ShieldCheckIcon /></div>
          <div>
            <strong>Current product status</strong>
            <p>This document distinguishes working RPC read paths and IPFS metadata preparation from disabled Solana transaction builders. Pool creation, first buy, swaps, fee claims and DAMM v2 migration submission are not enabled. This is a technical design document, not an investment offer or independent audit.</p>
          </div>
        </section>

        <section className="editorial-section editorial-contents">
          <div className="editorial-section-heading">
            <div><span className="editorial-section-number">CONTENTS</span><h2>Inside the paper</h2></div>
            <span className="editorial-muted">8 sections</span>
          </div>
          <div className="editorial-chapter-list">
            {chapters.map(([number, title, summary]) => (
              <a className="editorial-chapter" href={'#chapter-' + number} key={number}>
                <span>{number}</span>
                <span><strong>{title}</strong><small>{summary}</small></span>
                <span className="editorial-chapter-arrow">↗</span>
              </a>
            ))}
          </div>
        </section>

        <section className="editorial-section" id="chapter-01">
          <span className="editorial-section-number">01 / ABSTRACT</span>
          <h2>Launch on-chain. Inspect the state.</h2>
          <p>WELP UP is a non-custodial Solana launchpad interface built around Meteora Dynamic Bonding Curve (DBC) pools and DAMM v2 graduation. Its current release discovers configured DBC pools, reads reserves and fees from Solana RPC, derives prices from the published Q64.64 pool price, parses actual swap activity, prepares creator metadata and displays wallet-owned balances.</p>
          <p>A visible token card is not a trade. An IPFS metadata URI is not a mint or pool. A migration flag is not proof of permanent liquidity locking.</p>
        </section>

        <section className="editorial-section" id="chapter-02">
          <span className="editorial-section-number">02 / NON-CUSTODIAL ARCHITECTURE</span>
          <h2>The wallet remains the signing authority.</h2>
          <div className="editorial-principle-grid">
            <article><strong>Connected-wallet control</strong><p>WELP does not request seed phrases or wallet private keys. Future transaction approval must remain inside the user&apos;s connected Wallet Standard provider.</p></article>
            <article><strong>Server read-only boundary</strong><p>Helius server routes read Solana state; they do not sign pool, swap, claim or migration transactions.</p></article>
            <article><strong>No database dependency</strong><p>Pool state, mint supply, wallet balances and transaction history are read from Solana RPC. No database is required for the current read model.</p></article>
            <article><strong>Fail closed</strong><p>Missing PoolConfig, RPC failures, invalid accounts and unknown authority state remain unavailable rather than being replaced with demo data.</p></article>
          </div>
        </section>

        <section className="editorial-section" id="chapter-03">
          <span className="editorial-section-number">03 / ON-CHAIN DATA MODEL</span>
          <h2>Pool telemetry comes from Solana.</h2>
          <div className="editorial-detail-list">
            <div><strong>Pool discovery</strong><p>The server verifies the configured Meteora DBC PoolConfig owner, discriminator, byte layout and supported launch profile, then discovers its matching VirtualPool accounts.</p></div>
            <div><strong>Price and valuation</strong><p>Spot price is derived from DBC Q64.64 square-root price using integer arithmetic. FDV uses actual mint supply; it is not circulating market capitalization. SOL/USD uses a public DEX Screener WSOL pair, and USD values remain unavailable if a valid liquid pair is missing.</p></div>
            <div><strong>Token identity</strong><p>Names, tickers and image references come from Helius DAS for the DBC mint addresses. Missing token metadata falls back to the mint address rather than an invented name.</p></div>
            <div><strong>Trade history</strong><p>Recent signatures are parsed and reconciled against base/quote vault token-balance deltas. Candles are built from actual trades. A zero-trade pool shows “Awaiting First Trade”.</p></div>
          </div>
        </section>

        <section className="editorial-section" id="chapter-04">
          <span className="editorial-section-number">04 / CREATOR METADATA</span>
          <h2>Prepare the token identity before a launch.</h2>
          <p>The creator studio validates PNG, JPEG, WEBP or GIF image details and token metadata. For images up to 5 MB it requests a short-lived Pinata signed URL restricted to the declared size and MIME type, then uploads the image directly from the browser to Pinata. The server pins Metaplex-style JSON with the existing server-only PINATA_JWT. The returned IPFS URI does not create a token mint or DBC pool.</p>
        </section>

        <section className="editorial-section" id="chapter-05">
          <span className="editorial-section-number">05 / TARGET ECONOMICS</span>
          <h2>Configuration targets are not deployment facts.</h2>
          <p>The source-controlled launch profile targets standard SPL Token, one billion fixed supply, six decimals, WSOL quote, an initial virtual FDV near 18 SOL, graduation FDV near 128.5243 SOL and graduation after 35 SOL of quote reserve. It also records a 0.001 SOL pool-creation fee, 20% exponential opening trade fee over 120 one-slot periods, quote-token fee collection and a 50/50 creator/partner split of the non-protocol fee share.</p>
          <p>The configured integer reduction factor 247 yields an approximate 0.9945% fee after 120 periods, the nearest supported integer setting to the requested 1.00% target. Meteora&apos;s protocol fee share is deducted first: a 50/50 creator/partner allocation of the remaining 80% is 40% of gross trading fees each. The actual verified PoolConfig always takes precedence over UI targets.</p>
        </section>

        <section className="editorial-section" id="chapter-06">
          <span className="editorial-section-number">06 / GRADUATION AND LIQUIDITY</span>
          <h2>Migration is not proof of a permanent lock.</h2>
          <p>The DBC account&apos;s migrated flag indicates curve migration. It does not prove who owns the resulting DAMM v2 positions, how much LP is locked, the escrow address, the lock duration or withdrawal conditions. WELP shows the LP-lock state as unverified until DAMM v2 position and escrow accounts are independently decoded. No “100% LP locked” badge is inferred from DBC state alone.</p>
        </section>

        <section className="editorial-section" id="chapter-07">
          <span className="editorial-section-number">07 / TRANSACTION RELEASE GATES</span>
          <h2>Signing stays disabled until the protocol path is verified.</h2>
          <p>On-chain transaction submission remains disabled because the complete wallet integration, exact-message simulation, Devnet lifecycle and resulting-account verification gates have not all been independently signed off. Therefore DBC pool creation, atomic first buy, buy/sell swaps, creator and partner fee claims, and DAMM v2 migration submission remain unavailable in the public interface. Operator scripts verify public configuration, scan fee accumulators and inspect migration thresholds; they do not submit transactions.</p>
          <p>Before enabling any transaction, WELP requires a clean pinned SDK dependency graph, Wallet Standard integration, exact transaction simulation, Devnet create/buy/sell/claim/migrate testing, resulting account verification and an independent check of DAMM v2 permanent-lock state.</p>
        </section>

        <section className="editorial-section" id="chapter-08">
          <span className="editorial-section-number">08 / RISKS</span>
          <h2>Digital assets remain high risk.</h2>
          <p>Solana transactions may fail, be delayed or be irreversible once confirmed. Liquidity can be thin or disappear, prices can move sharply, token authorities and metadata can change, and wallets, providers, RPC infrastructure or smart contracts can fail or be compromised. Users may lose some or all assets. WELP does not guarantee execution, price, liquidity, returns, listings or capital protection.</p>
          <div className="editorial-bottom-actions">
            <Link href="/safety" className="primary-action">Review safety limits <ArrowUpRight size={14} /></Link>
            <Link href="/docs" className="home-outline-action">Read product documentation <ArrowUpRight size={14} /></Link>
            <a href="https://github.com/Alitiora-Initiative/WELP-UP/blob/main/WHITEPAPER.md" target="_blank" rel="noreferrer" className="editorial-source-link">Read source whitepaper <ArrowUpRight size={13} /></a>
          </div>
        </section>

        <footer className="editorial-document-footer">WELP UP! · Alitiora Initiative · Technical whitepaper · Digital assets can lose all value.</footer>
      </article>
    </main>
  );
}

function ShieldCheckIcon() {
  return <span aria-hidden="true">✓</span>;
}
