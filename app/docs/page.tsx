import Link from 'next/link';

export const metadata = {
  title: 'WELP UP Documentation',
  description: 'Product architecture, Meteora DBC integration and release gates for the WELP UP launchpad.',
};

const groups = [
  {
    title: 'Start here',
    links: [
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/README.md', 'Repository README', 'Product routes, setup, architecture and launch boundaries.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/ROADMAP.md', 'Roadmap', 'Delivered read features and ordered transaction release phases.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/LIMITS.md', 'Current controls', 'On-chain data semantics, metadata uploads and disabled actions.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/WHITEPAPER.md', 'Technical whitepaper', 'Protocol design, target economics and security boundaries.'],
    ],
  },
  {
    title: 'Protocol and application',
    links: [
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/METEORA_DBC_INTEGRATION.md', 'Meteora DBC integration', 'PoolConfig validation, DBC discovery, fee state and graduation reads.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/ARCHITECTURE.md', 'System architecture', 'Helius RPC, Helius DAS, DEX Screener pricing, Pinata and wallet boundaries.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/WELPUP_BUILD_BLUEPRINT.md', 'Build blueprint', 'Runtime contracts, data invariants and future SDK bridge requirements.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/FULL_SITE_UX_SYSTEM.md', 'UX system', 'Page anatomy, source labels, empty states and signing boundaries.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/PRODUCT_GROWTH_STRATEGY.md', 'Product strategy', 'Proposed trust, growth and performance-evidence roadmap.'],
    ],
  },
  {
    title: 'Operations and release security',
    links: [
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/RELEASE_GATES.md', 'Release gates', 'Required checks before any Solana transaction can be enabled.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/PRODUCTION_READINESS.md', 'Production readiness', 'Current external prerequisites and disabled capabilities.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/VERCEL_DEPLOYMENT_RUNBOOK.md', 'Vercel deployment runbook', 'Git deployment flow, environment configuration and rollback.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/programs/README.md', 'On-chain source', 'Retained Anchor program source and build status; not a live launch rail.'],
    ],
  },
];

export default function DocsPage() {
  return (
    <main className="terminal-page editorial-page docs-page">
      <article className="editorial-article docs-article">
        <header className="editorial-hero docs-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> WELP UP / LAUNCHPAD DOCUMENTATION</div>
          <h1>Inspect the system.<br /><span>Know the boundaries.</span></h1>
          <p className="editorial-deck">
            Technical documentation for the Meteora DBC launchpad: RPC-backed pool state, token metadata,
            fee telemetry, wallet holdings and the release checks required before transaction signing.
          </p>
        </header>
        <section className="editorial-notice editorial-notice-warning">
          <div className="editorial-notice-icon">!</div>
          <div>
            <strong>Current release boundary</strong>
            <p>
              The launchpad currently reads DBC data and prepares token metadata. Pool creation, initial buy,
              swaps, fee claims and DAMM v2 migration submission remain disabled pending the SDK security
              audit and complete Devnet lifecycle validation. A DBC migrated flag is not proof of permanent LP locking.
            </p>
          </div>
        </section>
        {groups.map((group) => (
          <section className="editorial-section docs-section" key={group.title}>
            <span className="editorial-section-number">WELP UP / DOCUMENTATION</span>
            <h2>{group.title}</h2>
            <div className="docs-gate-list">
              {group.links.map(([href, title, description]) => (
                <article key={href}>
                  <div>
                    <strong><Link href={href} target="_blank" rel="noreferrer">{title} ↗</Link></strong>
                    <p>{description}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
        <footer className="editorial-document-footer">WELP UP · Alitiora Initiative · Updated 13 December 2026</footer>
      </article>
    </main>
  );
}
