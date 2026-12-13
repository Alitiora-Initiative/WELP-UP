import Link from 'next/link';
import { ArrowUpRight, CircleDashed, LockKeyhole, ShieldCheck } from 'lucide-react';
import { LaunchStudioCreatorStudio } from '@/components/LaunchStudioCreatorStudio';
import { MeteoraDcbLaunchpad } from '@/components/MeteoraDcbLaunchpad';
import './launch-studio.css';

export const dynamic = 'force-dynamic';

const releaseStages = [
  {
    number: '01',
    label: 'Verified partner configuration',
    detail: 'Read the configured PoolConfig from Solana RPC and validate its DBC owner, discriminator, WSOL quote mint, fixed-supply flag and DAMM v2 migration option.',
    state: 'Read-only',
  },
  {
    number: '02',
    label: 'Wallet-signed DBC launches and swaps',
    detail: 'Gated until the Meteora SDK transaction layer is integrated with the existing Solana Kit wallet runtime and passes end-to-end Devnet simulation.',
    state: 'Disabled',
  },
  {
    number: '03',
    label: 'DAMM v2 graduation and fee claims',
    detail: 'Migration, LP-lock verification, creator claims and partner claims remain disabled until transaction flows and on-chain proofs are implemented.',
    state: 'Disabled',
  },
];

export default function LaunchStudioPage() {
  return (
    <main className="launchpad-page-v2">
      <section className="lp-hero-v2">
        <div>
          <p className="lp-kicker">WELP UP / METEORA DBC LAUNCHPAD</p>
          <h1>Build the launch.<span> Verify the curve.</span></h1>
          <p>
            WELP is adding Meteora Dynamic Bonding Curve as its launchpad protocol, with DAMM v2 as the graduation destination. This release begins with direct, read-only on-chain discovery. Token creation, swaps and fee claims are not presented as live before their transaction builders are verified.
          </p>
        </div>
        <div className="lp-hero-state">
          <strong><CircleDashed size={13} /> DBC INTEGRATION TRACK</strong>
          <small>Live account reads require a valid partner config and Solana RPC. All state-changing DBC actions remain disabled.</small>
        </div>
      </section>

      <MeteoraDcbLaunchpad />

      <section className="lp-discovery-v2 glass-panel" aria-labelledby="lp-stages-title">
        <div className="lp-section-head-v2">
          <div>
            <p className="lp-kicker">RELEASE GATES</p>
            <h2 id="lp-stages-title">From configuration to graduation.</h2>
          </div>
          <Link className="launchpad-text-link" href="/docs">Read project docs <ArrowUpRight size={14} /></Link>
        </div>
        <div className="lp-stage-grid">
          {releaseStages.map((stage) => (
            <article className="lp-stage" key={stage.number}>
              <span>{stage.number}</span>
              <div><strong>{stage.label}</strong><p>{stage.detail}</p></div>
              <small>{stage.state}</small>
            </article>
          ))}
        </div>
        <p className="lp-raw-note"><ShieldCheck size={14} /> Account discovery is not a token security audit or a guarantee of liquidity, fair distribution or graduation.</p>
      </section>

      <details className="lp-legacy-launch-details">
        <summary><LockKeyhole size={14} /> Existing external Pump.fun launch flow (legacy and separate from Meteora DBC)</summary>
        <div className="lp-legacy-launch-copy">
          <p>The existing PumpPortal integration is retained for compatibility. It creates tokens on the public Pump.fun bonding curve; it is not a WELP-operated curve, not a Meteora DBC launch and not part of WELP-controlled DAMM v2 graduation.</p>
          <LaunchStudioCreatorStudio />
        </div>
      </details>
    </main>
  );
}
