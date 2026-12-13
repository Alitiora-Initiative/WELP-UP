import Link from 'next/link';
import { ArrowUpRight, CheckCircle2, ChevronRight, CircleDashed, LockKeyhole, ShieldCheck, Wallet } from 'lucide-react';
import { LaunchStudioCreatorStudio } from '@/components/LaunchStudioCreatorStudio';
import { MeteoraDcbLaunchpad } from '@/components/MeteoraDcbLaunchpad';
import './launch-studio.css';

export const dynamic = 'force-dynamic';

const phaseTwoStages = [
  {
    number: '01',
    label: 'Wallet Standard bridge',
    detail: 'The connected browser wallet can be checked for legacy transaction signing and sign-and-send support without exporting keys.',
    state: 'Implemented',
    icon: Wallet,
    tone: 'ready',
  },
  {
    number: '02',
    label: 'Meteora SDK transaction builder',
    detail: 'SDK pool creation, optional atomic first-buy, IPFS metadata pinning and pre-sign RPC simulation are wired into the creator workspace.',
    state: 'Simulation ready',
    icon: CircleDashed,
    tone: 'working',
  },
  {
    number: '03',
    label: 'Devnet lifecycle simulation',
    detail: 'Create, buy, sell, reserve accounting, migration and fee-claim paths must pass simulation before launch controls can be enabled.',
    state: 'Locked',
    icon: LockKeyhole,
    tone: 'locked',
  },
];

export default function LaunchStudioPage() {
  return (
    <main className="launchpad-page-v2">
      <section className="lp-hero-v2">
        <div className="lp-hero-copy">
          <p className="lp-kicker"><span /> WELP UP / SOLANA LAUNCH STUDIO</p>
          <h1>Make your launch<br /><span>mean something.</span></h1>
          <p>
            A creator workspace for Meteora Dynamic Bonding Curve. Shape your token identity, review the partner configuration, and follow its journey from virtual curve to DAMM v2.
          </p>
          <div className="lp-hero-actions">
            <a className="lp-hero-primary" href="#dbc-launch-workspace">Open launch workspace <ChevronRight size={16} /></a>
            <Link className="lp-hero-secondary" href="/docs">Read protocol docs <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="lp-hero-art" aria-label="Meteora DBC to DAMM v2 launch flow">
          <span className="lp-art-orbit lp-art-orbit--outer" />
          <span className="lp-art-orbit lp-art-orbit--inner" />
          <div className="lp-art-core"><b>W</b><small>WELP UP</small></div>
          <div className="lp-art-node lp-art-node--one"><span>01</span><b>DBC</b><small>VIRTUAL CURVE</small></div>
          <div className="lp-art-node lp-art-node--two"><span>02</span><b>DAMM v2</b><small>GRADUATED POOL</small></div>
          <div className="lp-art-caption">FROM IDEA TO ON-CHAIN</div>
        </div>
      </section>

      <div className="lp-phase-bar">
        <div><span className="lp-phase-dot" /><b>PHASE 02</b><span>Wallet transaction bridge</span></div>
        <span className="lp-phase-status"><ShieldCheck size={13} /> Non-custodial by design</span>
      </div>

      <MeteoraDcbLaunchpad />

      <section className="lp-phase-two glass-panel" aria-labelledby="lp-phase-two-title">
        <div className="lp-section-head-v2">
          <div>
            <p className="lp-kicker">BUILD STATUS / PHASE 03</p>
            <h2 id="lp-phase-two-title">From token details to a simulated transaction.</h2>
            <p className="lp-section-copy">The SDK builder now prepares the DBC create-pool transaction and optional first-buy, pins immutable metadata, and simulates before wallet review. Signing remains gated until Devnet lifecycle certification.</p>
          </div>
          <span className="lp-phase-label">PHASE 03 / DEVNET VALIDATION</span>
        </div>
        <div className="lp-phase-grid">
          {phaseTwoStages.map((stage) => {
            const Icon = stage.icon;
            return (
              <article className={`lp-phase-card lp-phase-card--${stage.tone}`} key={stage.number}>
                <div className="lp-phase-card-top"><span>{stage.number}</span><Icon size={17} /></div>
                <strong>{stage.label}</strong>
                <p>{stage.detail}</p>
                <small>{stage.state}</small>
              </article>
            );
          })}
        </div>
        <p className="lp-phase-footnote"><CheckCircle2 size={14} /> Existing Pump.fun/PumpPortal creation remains separate from the Meteora DBC launch path.</p>
      </section>

      <details className="lp-legacy-launch-details">
        <summary><LockKeyhole size={14} /> Legacy external Pump.fun launch flow (separate protocol)</summary>
        <div className="lp-legacy-launch-copy">
          <p>This is the existing PumpPortal integration for the public Pump.fun bonding curve. It is not a Meteora DBC launch, does not use the DBC partner configuration, and does not control DAMM v2 graduation.</p>
          <LaunchStudioCreatorStudio />
        </div>
      </details>
    </main>
  );
}
