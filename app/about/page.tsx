import Link from 'next/link';
import { ArrowUpRight, ShieldCheck, Wallet } from 'lucide-react';
import { ACTIVE_CLUSTER, METEORA_DBC_PROGRAM_ID, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

export const metadata = {
  title: 'About WELP UP',
  description: 'About the non-custodial WELP UP Meteora Dynamic Bonding Curve launchpad.',
};

export default function AboutPage() {
  return (
    <main className="terminal-page editorial-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> ABOUT / WELP UP</div>
          <h1>Launch on-chain.<br /><span>Keep control.</span></h1>
          <p className="editorial-deck">WELP UP is a non-custodial Solana token launchpad and trading terminal built on Meteora Dynamic Bonding Curve and DAMM v2.</p>
        </header>
        <section className="editorial-section">
          <span className="editorial-section-number">01 / WHAT WE BUILD</span>
          <h2>A terminal around deployed protocols.</h2>
          <p>WELP reads DBC PoolConfig and VirtualPool accounts, token supply and authorities, fee accumulators, parsed trades and vault-balance changes. Creators can prepare token metadata; traders can inspect pool state, quotes and supported transactions; creators and partners can inspect on-chain fee balances.</p>
          <p>Stage 1 integrates Meteora&apos;s already-deployed DBC program <code>{METEORA_DBC_PROGRAM_ID}</code> and DAMM v2. WELP does not deploy a custom Rust program to create a bonding curve.</p>
        </section>
        <section className="editorial-section">
          <span className="editorial-section-number">02 / HOW SIGNING WORKS</span>
          <h2>Your wallet is the signer.</h2>
          <div className="editorial-principle-grid">
            <article><Wallet size={19} /><strong>Connected account</strong><p>Use a supported Solana Wallet Standard wallet or Trust Wallet provider.</p></article>
            <article><ShieldCheck size={19} /><strong>Simulate first</strong><p>The app builds and simulates the exact Meteora SDK transaction before asking the wallet to sign.</p></article>
          </div>
          <p>WELP never asks for a seed phrase or a private key. The configured public partner fee-claimer address is <code>{PARTNER_FEE_CLAIMER}</code>.</p>
        </section>
        <section className="editorial-section">
          <span className="editorial-section-number">03 / CURRENT NETWORK</span>
          <h2>{ACTIVE_CLUSTER.toUpperCase()} is active.</h2>
          <p>The current Stage 1 cluster is Devnet. Public PoolConfig addresses are only populated after their account is created and verified on the matching cluster. Mainnet activation is a separate partner-only action on the Rewards page.</p>
          <div className="editorial-bottom-actions"><Link href="/docs" className="primary-action">Read the docs <ArrowUpRight size={14} /></Link><Link href="/safety" className="home-outline-action">Safety rules <ArrowUpRight size={14} /></Link><Link href="/rewards" className="home-outline-action">Launch rewards <ArrowUpRight size={14} /></Link></div>
        </section>
        <footer className="editorial-document-footer">WELP UP · Alitiora Initiative · Non-custodial by design</footer>
      </article>
    </main>
  );
}