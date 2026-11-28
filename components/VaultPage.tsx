import Link from 'next/link';
import { AppSidebar } from '@/components/AppSidebar';

const providerRails = [
  {
    name: 'Jupiter Swap API v2',
    state: 'Referral route gated',
    detail: 'WELP checks the referral account and the token account for the exact fee mint returned by each order before it returns a signable swap. A configured environment variable alone is not proof of a collected fee.',
  },
  {
    name: 'Meteora Dynamic Bonding Curve',
    state: 'Partner fee claims pending',
    detail: 'The DBC SDK builder, verified Partner Config, fee-claimer authority and confirmed claim flow are not connected in WELP. No Meteora fee balance or claim is available here.',
  },
  {
    name: 'Raydium LaunchLab',
    state: 'Platform fee claims pending',
    detail: 'The LaunchLab SDK builder, verified PlatformConfig, fee-recipient checks and confirmed claim flow are not connected in WELP. No Raydium fee balance or claim is available here.',
  },
];

export function VaultPage() {
  return (
    <main className="app-shell">
      <AppSidebar active="vault" status="No live fee claims" />
      <section className="workspace">
        <header className="topbar">
          <div className="breadcrumb"><span>WORKSPACE</span><span className="crumb-slash">/</span><strong>Fees &amp; treasury</strong></div>
        </header>
        <div className="page-content">
          <section className="welcome-row">
            <div>
              <p className="eyebrow">NON-CUSTODIAL FEES · READINESS ONLY</p>
              <h1>Fees &amp; treasury <em>readiness.</em></h1>
              <p className="welcome-copy">This workspace tracks the integrations WELP would need to collect and distribute protocol fees. It is not a user deposit vault: users keep their assets in their own wallets, and every future claim must be supported by verified on-chain accounts and an owner-approved wallet signature.</p>
            </div>
          </section>

          <section className="panel" style={{ padding: 26, maxWidth: 1100 }}>
            <p className="eyebrow">CURRENT RELEASE STATE</p>
            <h2>No deposits, withdrawals or fee claims are live.</h2>
            <p>WELP has not deployed its planned fee registry or splitter programs to mainnet. No user principal is accepted, no pooled balance is maintained, no provider fee is represented as claimable, and no automated transfer is authorized by this page.</p>
            <p><strong>Do not send SOL or tokens to the placeholder vault or treasury program addresses.</strong> There is no published WELP mainnet vault PDA or verified claim destination.</p>
          </section>

          <section style={{ marginTop: 22, maxWidth: 1100 }}>
            <div style={{ marginBottom: 14 }}>
              <p className="eyebrow">PROVIDER-BY-PROVIDER STATUS</p>
              <h2>Fee collection and claim rails</h2>
              <p className="welcome-copy">Each provider has its own configuration, supported fee assets and claim permissions. One integration does not imply that another is active.</p>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
              {providerRails.map((item) => (
                <article className="panel" key={item.name} style={{ padding: 20, minWidth: 0 }}>
                  <p className="eyebrow">{item.state}</p>
                  <h3>{item.name}</h3>
                  <p>{item.detail}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="panel" style={{ padding: 26, maxWidth: 1100, marginTop: 22 }}>
            <p className="eyebrow">PROPOSED TREASURY POLICY · NOT DEPLOYED</p>
            <h2>14-day distribution model</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginTop: 18 }}>
              <div><strong>60% · planned distribution</strong><p>Proposed developer allocation from eligible, confirmed protocol fee inflows.</p></div>
              <div><strong>40% · planned reserve</strong><p>Proposed reserve retained by the treasury policy for future operating and security needs.</p></div>
            </div>
            <p>The 60/40 split and epoch calculation are currently design/documentation only. No on-chain splitter, epoch accounting, claim authority or verified claimable balance is deployed. The interface intentionally has no “claim” button or estimated earnings.</p>
          </section>

          <section className="panel" style={{ padding: 26, maxWidth: 1100, marginTop: 22 }}>
            <p className="eyebrow">RELEASE REQUIREMENTS</p>
            <h2>What must be verified before claims open</h2>
            <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
              <p>01 · Provider SDK instructions, program IDs, fee configurations and recipient authorities are pinned and verified against current on-chain accounts.</p>
              <p>02 · Registry and splitter programs pass adversarial tests, reproducible SBF builds and independent Solana security review.</p>
              <p>03 · Devnet launch, fee accrual, claim, retry and pause flows are tested with dedicated Devnet keys.</p>
              <p>04 · Mainnet program binaries, upgrade authorities, fee destinations and balances are independently checked before an explicit operator release.</p>
            </div>
            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginTop: 22 }}>
              <Link href="/docs">Read integration docs →</Link>
              <Link href="/safety">Review safety controls →</Link>
              <Link href="https://github.com/Alitiora-Initiative/WELP-UP/blob/feat/lean-dual-rail-staging/docs/MAINNET_ACTIVATION_NOV2027.md" target="_blank" rel="noreferrer">Mainnet activation gates →</Link>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
