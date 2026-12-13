import Link from 'next/link';
import { ArrowUpRight, BookOpen, CircleHelp, ShieldCheck } from 'lucide-react';
import { ACTIVE_CLUSTER, DEVNET_DBC_CONFIG, MAINNET_DBC_CONFIG, METEORA_DBC_PROGRAM_ID, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

export const metadata = {
  title: 'WELP UP Documentation',
  description: 'Architecture, configuration, wallet signing, Meteora DBC and DAMM v2 release information.',
};

const references = [
  { title: 'Repository README', description: 'Project overview, exact Stage 1 settings, supported commands and network flow.', href: 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/README.md' },
  { title: 'System architecture', description: 'Client/server trust boundaries, wallet signing, APIs and DAMM v2 position checks.', href: 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/ARCHITECTURE.md' },
  { title: 'Meteora integration', description: 'PoolConfig fields, curve economics, create/swap/claim/migration and LP verification.', href: 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/METEORA_DBC_INTEGRATION.md' },
  { title: 'Release checks', description: 'Automated tests and the required live Devnet receipts for certification.', href: 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/RELEASE_GATES.md' },
  { title: 'Dependency security', description: 'SDK dependency policy, key handling and transaction simulation requirements.', href: 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/SECURITY_DEPENDENCIES.md' },
  { title: 'Vercel operations', description: 'Existing runtime variables, preview checks, Mainnet activation and rollback.', href: 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/VERCEL_DEPLOYMENT_RUNBOOK.md' },
];

export default function DocsPage() {
  return (
    <main className="terminal-page editorial-page docs-page">
      <article className="editorial-article docs-article">
        <header className="editorial-hero docs-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> WELP UP / STAGE 1 DOCUMENTATION</div>
          <h1>Inspect the system.<br /><span>Know the boundaries.</span></h1>
          <p className="editorial-deck">Technical documentation for a non-custodial launchpad built on the deployed Meteora DBC program and DAMM v2.</p>
        </header>
        <section className="editorial-notice editorial-notice-warning">
          <div className="editorial-notice-icon"><ShieldCheck size={18} /></div>
          <div>
            <strong>Current cluster and config state</strong>
            <p>Active cluster: {ACTIVE_CLUSTER.toUpperCase()}. DBC program: {METEORA_DBC_PROGRAM_ID}. Devnet PoolConfig: {DEVNET_DBC_CONFIG || 'not configured / not verified'}. Mainnet PoolConfig: {MAINNET_DBC_CONFIG || 'intentionally empty until founder initialization'}. Partner fee claimer: {PARTNER_FEE_CLAIMER}.</p>
            <p>A transaction is reported as successful only after confirmation and an on-chain state re-read. A DBC migration flag alone is not proof of permanent LP locking.</p>
          </div>
        </section>
        <section className="editorial-section docs-section">
          <span className="editorial-section-number">REFERENCE / TECHNICAL DOCUMENTATION</span>
          <h2>Maintained references</h2>
          <div className="docs-gate-list">
            {references.map((item) => (
              <article key={item.href}>
                <div><strong><a href={item.href} target="_blank" rel="noreferrer">{item.title} <ArrowUpRight size={13} /></a></strong><p>{item.description}</p></div>
              </article>
            ))}
          </div>
        </section>
        <section className="editorial-section docs-section">
          <span className="editorial-section-number">TRUST / SAFETY</span>
          <h2>Understand what the interface proves</h2>
          <div className="docs-gate-list">
            <article><BookOpen size={20} /><div><strong><Link href="/about">About WELP UP</Link></strong><p>What the launchpad is built on and how the non-custodial signing flow works.</p></div></article>
            <article><CircleHelp size={20} /><div><strong><Link href="/faq">Frequently asked questions</Link></strong><p>Devnet status, wallet compatibility, config costs and LP-lock disclosures.</p></div></article>
            <article><ShieldCheck size={20} /><div><strong><Link href="/safety">Safety and risk rules</Link></strong><p>Wallet authority, simulation boundaries and digital-asset risks.</p></div></article>
          </div>
        </section>
        <footer className="editorial-document-footer">WELP UP · Alitiora Initiative · {ACTIVE_CLUSTER.toUpperCase()} · Updated 13 December 2026</footer>
      </article>
    </main>
  );
}