import Link from 'next/link';

export const metadata = {
  title: 'Documentation',
  description: 'Current WELP UP product, system architecture and release boundaries.',
};

const groups = [
  {
    title: 'Start here',
    links: [
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/README.md', 'Repository README', 'Meteora DBC launchpad, current APIs and release boundaries.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/ARCHITECTURE.md', 'System architecture', 'Wallet, Helius RPC, Pinata metadata and on-chain data boundaries.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/RELEASE_GATES.md', 'Release gates', 'Evidence required before enabling transactions or promoting changes.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/ROADMAP.md', 'Roadmap', 'Staged work and acceptance criteria.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/LIMITS.md', 'Current controls', 'Pool discovery, metadata preparation and disabled transaction controls.'],
    ],
  },
  {
    title: 'Product integrations',
    links: [
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/METEORA_DBC_INTEGRATION.md', 'Meteora DBC', 'PoolConfig validation, live DBC reads, economics and transaction release gates.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/AI_AGENT_RUNTIME.md', 'AI analyst', 'Read-only market explanation runtime.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/WEBACY_INTEGRATION.md', 'Webacy', 'Token risk-screening integration.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/FEES_AND_TREASURY.md', 'Fees and treasury', 'Jupiter referral versus proposed WELP fee design.'],
    ],
  },
  {
    title: 'Operations and security',
    links: [
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/PRODUCTION_READINESS.md', 'Production readiness', 'Live deployment and provider readiness checklist.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/VERCEL_DEPLOYMENT_RUNBOOK.md', 'Vercel runbook', 'Preview and production promotion steps.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/programs/README.md', 'On-chain programs', 'Anchor source, tests and deployment warnings.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/VAULT_PROGRAM_SECURITY_REVIEW.md', 'Vault review', 'Internal review, not an independent audit.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/vault/ARCHITECTURE.md', 'Vault architecture', 'Unreleased source design.'],
      ['https://github.com/Alitiora-Initiative/WELP-UP/blob/main/docs/vault/THREAT_MODEL.md', 'Vault threat model', 'Unreleased source risks and controls.'],
    ],
  },
];

export default function DocsPage() {
  return (
    <main className="terminal-page editorial-page docs-page">
      <article className="editorial-article docs-article">
        <header className="editorial-hero docs-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> WELP UP / CURRENT DOCUMENTATION</div>
          <h1>One product.<br /><span>Clear boundaries.</span></h1>
          <p className="editorial-deck">Documentation for the current Solana market console, user-signed swaps and staged Meteora Launch Studio. Experimental branches and source scaffolds are not production features.</p>
        </header>
        <section className="editorial-notice editorial-notice-warning">
          <div className="editorial-notice-icon">!</div>
          <div><strong>Production status</strong><p>Manual swaps are user-signed and fail closed behind token/provider checks. Meteora DBC pool state, trading history and fees are read directly from Solana RPC. Pool creation and trade submission are still release-gated. The launchpad currently reads DBC data and prepares metadata; Solana transaction signing remains disabled until SDK and Devnet gates pass.</p></div>
        </section>
        {groups.map((group) => (
          <section className="editorial-section docs-section" key={group.title}>
            <span className="editorial-section-number">WELP UP / DOCUMENTATION</span>
            <h2>{group.title}</h2>
            <div className="docs-gate-list">
              {group.links.map(([href, title, description]) => (
                <article key={href}>
                  <div><strong><Link href={href} target="_blank" rel="noreferrer">{title} ↗</Link></strong><p>{description}</p></div>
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
