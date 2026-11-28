import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, CircleDashed, LockKeyhole } from 'lucide-react';
import { LaunchStudioCreatorStudio } from '@/components/LaunchStudioCreatorStudio';
import './launch-studio.css';

export const dynamic = 'force-dynamic';

const launchStages = [
  {
    label: 'Creator-owned token metadata',
    detail: 'Your name, ticker, description, links and logo remain intact. WELP-UP attribution is limited to launch provenance and the contract-address record.',
    state: 'Live',
  },
  {
    label: 'Pump.fun bonding curve',
    detail: 'The wallet signs a real pump.fun create transaction through PumpPortal; the mint address is the public CA.',
    state: 'Live',
  },
  {
    label: 'WELP custom program rail',
    detail: 'Creator-defined supply and decimals remain unavailable until the executable mainnet program and explicit operator gate are confirmed. Deployment status is not an independent audit.',
    state: 'Disabled pending verified deployment',
  },
];

export default function LaunchStudioPage() {
  return (
    <main className="launchpad-page-v2">
      <section className="lp-hero-v2">
        <div>
          <p className="lp-kicker">WELP UP / SOLANA LAUNCH STUDIO</p>
          <h1>Launch on your terms<span>.</span></h1>
          <p>
            Launch Studio keeps the existing wallet-signed Pump.fun path separate from the planned Meteora DBC and Raydium LaunchLab integrations. The two provider rails are displayed for readiness tracking only; neither can prepare or submit transactions until its SDK, fee configuration, account checks and release tests are complete.
          </p>
        </div>
        <div className="lp-hero-state">
          <strong>DUAL LAUNCH RAIL</strong>
          <small>Pump.fun rail: wallet-signed via PumpPortal. Custom rail: disabled pending reviewed deployment.</small>
        </div>
      </section>

      <section className="lp-provider-rails glass-panel" aria-labelledby="lp-provider-rails-title">
        <div className="lp-section-head-v2">
          <div>
            <p className="lp-kicker">PLANNED PROVIDER INTEGRATIONS</p>
            <h2 id="lp-provider-rails-title">Two launch rails. Both gated.</h2>
          </div>
          <span className="lp-count-v2"><LockKeyhole size={13} /> No provider transactions enabled</span>
        </div>
        <div className="lp-provider-grid">
          <article className="lp-provider-card">
            <div className="lp-provider-card-top">
              <strong>Meteora Dynamic Bonding Curve</strong>
              <span>INTEGRATION PENDING</span>
            </div>
            <p>Planned DBC creation and graduation route, using a pinned SDK and a verified partner configuration.</p>
            <div className="lp-provider-facts">
              <small><b>Base-token decimals</b> 6–9 (provider constraint)</small>
              <small><b>Fee path</b> Partner fee claimer and migrated-pool permissions require verification</small>
              <small><b>Launch status</b> No WELP transaction builder or live Partner Config is connected</small>
            </div>
          </article>
          <article className="lp-provider-card">
            <div className="lp-provider-card-top">
              <strong>Raydium LaunchLab</strong>
              <span>INTEGRATION PENDING</span>
            </div>
            <p>Planned LaunchLab creation and supported graduation route. The implementation must follow the current official SDK and on-chain configuration.</p>
            <div className="lp-provider-facts">
              <small><b>Configuration</b> PlatformConfig and fee recipients not verified by WELP</small>
              <small><b>Fee path</b> Creator / platform fee settlement and claim instructions not integrated</small>
              <small><b>Launch status</b> No WELP transaction builder or live PlatformConfig is connected</small>
            </div>
          </article>
        </div>
        <p className="lp-provider-footnote"><LockKeyhole size={13} /> These are roadmap integrations, not selectable or simulated launch routes. The existing Pump.fun / PumpPortal flow below is a separate provider path and does not imply that either integration is live.</p>
      </section>

      <section className="lp-discovery-v2 glass-panel" aria-labelledby="lp-discovery-title">
        <div className="lp-section-head-v2">
          <div>
            <p className="lp-kicker">DISCOVERY</p>
            <h2 id="lp-discovery-title">Explore launches</h2>
          </div>
          <span className="lp-count-v2"><CircleDashed size={13} /> Live indexer unavailable</span>
        </div>
        <div className="lp-empty-v2">
          <span className="lp-empty-icon"><CheckCircle2 size={20} /></span>
          <strong>Live launch discovery is not available</strong>
          <p>
            No mainnet launch indexer is configured for this program. The page
            cannot currently read verified launch-state accounts, so it does
            not display sample tokens, estimated prices or fabricated volume.
          </p>
        </div>
        <p className="lp-raw-note">
          <LockKeyhole size={13} /> Listings must be backed by finalized mainnet
          mint, launch-state, token allocation, quote reserve and pool accounts.
        </p>
      </section>

      <LaunchStudioCreatorStudio />

      <section className="lp-discovery-v2 glass-panel" aria-labelledby="lp-stages-title">
        <div className="lp-section-head-v2">
          <div>
            <p className="lp-kicker">PROTOCOL LIFECYCLE</p>
            <h2 id="lp-stages-title">From mint to market.</h2>
          </div>
          <Link className="launchpad-text-link" href="/docs">
            Read project docs <ArrowUpRight size={14} />
          </Link>
        </div>
        <div className="lp-stage-grid">
          {launchStages.map((stage, index) => (
            <article className="lp-stage" key={stage.label}>
              <span>0{index + 1}</span>
              <div>
                <strong>{stage.label}</strong>
                <p>{stage.detail}</p>
              </div>
              <small>{stage.state}</small>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
