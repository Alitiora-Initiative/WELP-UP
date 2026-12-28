import Link from 'next/link';
import { ArrowUpRight, BookOpen, FileText, ShieldCheck } from 'lucide-react';
import '@/components/launchpad-docs.css';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata = {
  title: 'WELP UP Documentation',
  description: 'Documentation for WELP creator launches, verified-pool Mainnet DBC trading, fee boundaries and the Meteora DBC launchpad.',
  alternates: { canonical: '/docs' },
  ...createWelpSocialMetadata({
    title: "WELP UP Documentation",
    description: "Documentation for WELP creator launches, verified-pool Mainnet DBC trading, fee boundaries and the Meteora DBC launchpad.",
    path: '/docs',
  }),
};

const groups = [
  {
    title: 'Product and protocol',
    description: 'What WELP does today and how it reads Meteora DBC state.',
    icon: BookOpen,
    links: [
      ['README.md', 'Product overview', 'Current pages, setup, runtime architecture and enabled capabilities.'],
      ['ROADMAP.md', 'Development roadmap', 'Completed launchpad work and the remaining release phases.'],
      ['LIMITS.md', 'Current capabilities and limits', 'What the current release reads, prepares and deliberately does not execute.'],
      ['WHITEPAPER.md', 'Technical whitepaper v3.0', 'In-depth protocol, creator launch, costs, fee splits, claims, trading, graduation and risk disclosure.'],
      ['docs/CURRENT_PRODUCTION_STATUS_2026-12-28.md', 'Current production verification', 'Exact deployed SHA, live endpoint results, fee-claim state and remaining evidence boundaries.'],
      ['docs/METEORA_DBC_INTEGRATION.md', 'Meteora DBC integration', 'PoolConfig validation, pool decoding, fee telemetry and migration state.'],
      ['docs/LAUNCH_TIERS.md', 'Blitz & Titan launch tiers', 'Both shared partner-owned Blitz and Titan PoolConfigs are finalized; creator-owned profiles are separate. Exact FDV and reserve targets.'],
      ['docs/ARCHITECTURE.md', 'Application architecture', 'Solana RPC, Helius DAS, Pinata, wallet connection and route boundaries.'],
    ],
  },
  {
    title: 'Operations and verification',
    description: 'Configuration and service checks for enabled transaction paths, plus the remaining release gates.',
    icon: ShieldCheck,
    links: [
      ['docs/RELEASE_GATES.md', 'Transaction release gates', 'Transaction-by-transaction safety requirements and remaining release gates; some creator launch, DBC trading and creator-claim paths are already enabled.'],
      ['docs/PRODUCTION_READINESS.md', 'Production readiness', 'Current environment requirements, deployment checks and known limitations.'],
      ['docs/VERCEL_DEPLOYMENT_RUNBOOK.md', 'Vercel deployment runbook', 'Preview and Production deployment policy, smoke checks and failure handling.'],
      ['WELPUP_BUILD_BLUEPRINT.md', 'Build blueprint', 'Data invariants, wallet boundaries and implementation contracts.'],
      ['docs/FULL_SITE_UX_SYSTEM.md', 'Interface and accessibility system', 'Page structure, responsive behavior, content hierarchy and accessibility rules.'],
    ],
  },
  {
    title: 'Policies',
    description: 'User-facing disclosures and service policies.',
    icon: FileText,
    links: [
      ['TERMS.md', 'Terms of use', 'Service scope, wallet responsibility and third-party protocol boundaries.'],
      ['PRIVACY.md', 'Privacy policy', 'Data processed by the launchpad and its service providers.'],
    ],
  },
];

const base = 'https://github.com/Alitiora-Initiative/WELP-UP/blob/main/';

export default function DocsPage() {
  return (
    <main className="wl-docs-page">
      <header className="wl-docs-hero">
        <div className="wl-docs-eyebrow"><BookOpen size={14} /> PRODUCT DOCUMENTATION</div>
        <h1>WELP UP <span>docs.</span></h1>
        <p>Everything about the Meteora DBC launchpad: product capabilities, on-chain data, creator metadata, wallet boundaries and release checks.</p>
      </header>
      <section className="wl-docs-groups">
        {groups.map((group) => {
          const Icon = group.icon;
          return (
            <section className="wl-docs-group" key={group.title}>
              <header><Icon size={18} /><div><h2>{group.title}</h2><p>{group.description}</p></div></header>
              <div className="wl-docs-links">
                {group.links.map(([file, title, detail]) => (
                  <a href={base + file} target="_blank" rel="noreferrer" key={file}>
                    <span><strong>{title}</strong><small>{detail}</small></span>
                    <ArrowUpRight size={15} />
                  </a>
                ))}
              </div>
            </section>
          );
        })}
      </section>
      <p className="wl-docs-note">Documentation describes implementation and release intent; it is not proof that a PoolConfig is initialized, a transaction is enabled or a liquidity position is locked.</p>
      <div className="wl-docs-footer"><Link href="/safety">Read safety boundaries <ArrowUpRight size={13} /></Link><Link href="/system-status">View service status <ArrowUpRight size={13} /></Link><Link href="/devnet-evidence">Browse Devnet test records <ArrowUpRight size={13} /></Link><Link href="/liquidity">Inspect liquidity and locks <ArrowUpRight size={13} /></Link></div>
    </main>
  );
}
