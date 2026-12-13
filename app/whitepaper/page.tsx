import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';

export const metadata = {
  title: 'Whitepaper',
  description: 'Official WELP UP technical whitepaper and current product status.',
};

const chapters = [
  ['01', 'Abstract', 'A browser-based Solana market research and wallet-signed trading console with a staged Meteora DBC Launch Studio.'],
  ['02', 'Design principles', 'User-controlled signing, observable inputs, fail-closed behavior, verifiable history, least authority, and transparent economics.'],
  ['03', 'Current system', 'Live market discovery, deterministic signals, user-signed Jupiter swaps, public wallet reads and read-only Meteora DBC discovery on production main.'],
  ['04', 'Vault architecture', 'Anchor vault and treasury source exists for engineering, but is not a verified production custody deployment and must not receive deposits.'],
  ['05', 'Agents and copy trading', 'The current analyst is read-only. No autonomous execution, copy trading or unattended signer is enabled.'],
  ['06', 'Fees and governance', 'The 0.50% WELP fee and 60/40 epoch distribution are policy design, not live revenue. A Jupiter referral fee is separate and only active when its server-side account is configured and verified.'],
  ['07', 'Security and risks', 'Threats, launch gates, irreversibility, liquidity risk, smart-contract risk, and no guarantee of returns.'],
];

export default function WhitepaperPage() {
  return (
    <main className="terminal-page editorial-page whitepaper-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> OFFICIAL TECHNICAL PUBLICATION</div>
          <div className="editorial-meta"><span>VERSION 1.2</span><span>13 DECEMBER 2026</span><span>SOLANA NETWORK</span></div>
          <h1>WELP UP<span>!</span></h1>
          <p className="editorial-deck">A browser-based Solana market research and wallet-signed trading console, with a staged Meteora DBC Launch Studio.</p>
        </header>

        <section className="editorial-notice" aria-label="Current product status">
          <div className="editorial-notice-icon"><ShieldCheckIcon /></div>
          <div>
            <strong>Current product status</strong>
            <p>This paper distinguishes available application functionality from gated protocol designs. Meteora DBC is read-only on production main; PumpPortal is a separate legacy launch provider. The vault is not deployed or audited on mainnet, unattended agents are not active, and WELP’s proposed 0.50% fee is not live treasury revenue. This document is not an investment offer or security audit.</p>
          </div>
        </section>

        <section className="editorial-section editorial-contents">
          <div className="editorial-section-heading">
            <div><span className="editorial-section-number">CONTENTS</span><h2>Inside the paper</h2></div>
            <span className="editorial-muted">7 sections</span>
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
          <h2>Market intelligence with user-controlled execution.</h2>
          <p>WELP UP is a Solana market-analysis and wallet-approved trading interface. It reads live market information, evaluates assets against published rules, and prepares supported swap routes for the connected wallet to review and sign. The application does not take custody of wallet keys or perform unattended trades.</p>
        </section>

        <section className="editorial-section" id="chapter-02">
          <span className="editorial-section-number">02 / DESIGN PRINCIPLES</span>
          <h2>Boundaries are part of the product.</h2>
          <div className="editorial-principle-grid">
            <article><strong>User-controlled signing</strong><p>Every supported transaction is reviewed and signed by the user&apos;s wallet.</p></article>
            <article><strong>Observable inputs</strong><p>Signals rely on retrieved market fields and explicit deterministic rules.</p></article>
            <article><strong>Fail-closed behavior</strong><p>Missing or unverified infrastructure blocks the affected action rather than falling back to a simulation.</p></article>
            <article><strong>Verifiable history</strong><p>Confirmed on-chain signatures establish execution; local browser records are supplemental.</p></article>
            <article><strong>Least authority</strong><p>Any future executor must have narrow, revocable permissions and never receive the user&apos;s primary wallet secret.</p></article>
            <article><strong>Transparent economics</strong><p>Fees, recipients, release rules and limitations must be disclosed and reconciled against on-chain state.</p></article>
          </div>
        </section>

        <section className="editorial-section" id="chapter-03">
          <span className="editorial-section-number">03 / CURRENT SYSTEM</span>
          <h2>What the application does today.</h2>
          <div className="editorial-detail-list">
            <div><strong>Market data and signals</strong><p>The web application reads Solana token and market information from Jupiter Token API v2. Eligibility is calculated from provider fields and explicit risk rules. Missing or stale data should be shown as unavailable, not replaced with fabricated values.</p></div>
            <div><strong>Wallet and swap flow</strong><p>The interface requests a Jupiter Swap API v2 order only after input validation, Webacy screening and configured referral checks, then hands the transaction to the connected wallet for signing. A quote is not a fill; a confirmed transaction signature is evidence of execution.</p></div>
            <div><strong>Automation and AI research</strong><p>The AI analyst provides one-request read-only commentary over a bounded market snapshot. It has no signing, order, transaction or wallet tools. No unattended trading agent or persistent background execution service is enabled.</p></div>
            <div><strong>Portfolio and activity</strong><p>Public wallet balances and transaction signatures are read from Solana RPC. Local snapshots and preferences are supplemental, may be cleared by the browser, and are not a complete accounting record.</p></div>
            </div>
            <div className="editorial-detail-list">
            <div><strong>Launch Studio and providers</strong><p>Production Meteora DBC support verifies a partner PoolConfig and discovers real pools; it does not submit create, buy, sell, claim or migration transactions. PumpPortal/Pump.fun remains a separate legacy provider route and is not a Meteora launch.</p></div>
            </div>
        </section>

        <section className="editorial-section" id="chapter-04">
          <span className="editorial-section-number">04 / VAULT ARCHITECTURE</span>
          <h2>A proposed per-owner authority model.</h2>
          <p>The repository contains Anchor/Rust vault and treasury source for engineering and testing. It is not a verified production deployment or an available custody service; deposits, automated swaps and fee claims must remain disabled.</p>
          <div className="editorial-callout editorial-callout-warning">
            <strong>Not an available mainnet custody service</strong>
            <p>The checked-in program ID is not a verified production deployment. Automated swaps, SPL-token position accounting, executor settlement and recovery paths remain disabled or incomplete. Do not send funds to a PDA derived from an unverified program ID.</p>
          </div>
        </section>

        <section className="editorial-section" id="chapter-05">
          <span className="editorial-section-number">05 / AGENTS AND COPY TRADING</span>
          <h2>Research and execution remain separate.</h2>
          <p>The current market analyst is intended to provide read-only commentary over retrieved market context. The proposed executor architecture is separate and must not gain access to a user&apos;s primary wallet secret. No unattended trading or verified copy-trading performance is currently available.</p>
        </section>

        <section className="editorial-section" id="chapter-06">
          <span className="editorial-section-number">06 / FEES AND GOVERNANCE</span>
          <h2>Target economics are not collected revenue.</h2>
          <p>The target protocol fee is 0.50% of gross input for swaps that execute through a WELP-controlled, fee-enforcing on-chain instruction. Jupiter referral fees are only active when the server-owned referral account and fee are configured and validated. No active WELP on-chain treasury fee collection should be inferred from the target policy. Jupiter or route providers may still charge their own fees.</p>
          <p>The documented 60/40 developer and protected-reserve distribution after a 14-day epoch is a policy design until implemented and verified against mainnet records. WELP cannot intercept arbitrary transfers or swaps routed directly through other protocols.</p>
        </section>

        <section className="editorial-section" id="chapter-07">
          <span className="editorial-section-number">07 / SECURITY AND RISKS</span>
          <h2>Digital assets remain high risk.</h2>
          <p>Solana transactions may fail, be delayed or be irreversible once confirmed. Liquidity can disappear, prices can move sharply, token authorities can change, and wallets, providers, RPC infrastructure or smart contracts can fail or be compromised. Users may lose some or all assets. WELP does not guarantee execution price, liquidity, returns or capital protection.</p>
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
