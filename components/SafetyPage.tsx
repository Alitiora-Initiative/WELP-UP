import Link from 'next/link';
import { AlertTriangle, CheckCircle2, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import './launchpad-safety.css';

const boundaries = [
  {
    title: 'Your wallet controls signing',
    detail: 'WELP connects to a compatible Solana wallet. The application must never ask for a seed phrase, private key or wallet export. Review the network and every requested transaction in your wallet.',
  },
  {
    title: 'Pool data comes from the chain',
    detail: 'Pool discovery and token details are decoded from Meteora DBC accounts through Solana RPC. Missing or invalid fields stay unavailable; they are not replaced with sample values.',
  },
  {
    title: 'Metadata pinning is one step in a launch',
    detail: 'The creator studio pins the token image and metadata JSON to public IPFS. Pinning alone does not create a token or pool. The launch flow then prepares a creator-owned PoolConfig, quotes and simulates the DBC pool plus positive first buy, and asks your wallet to approve the transaction. WELP never receives your private key or signs for you.',
  },
  {
    title: 'Migration is not proof of a permanent lock',
    detail: 'A DBC migration flag does not prove the DAMM v2 position, escrow ownership or permanent liquidity lock. WELP labels those details unverified until the accounts are independently decoded.',
  },
];

export function SafetyPage() {
  return (
    <main className="wl-safety-page">
      <header className="wl-safety-hero">
        <div className="wl-safety-eyebrow"><ShieldCheck size={14} /> WALLET AND PROTOCOL SAFETY</div>
        <h1>Understand the <span>boundaries.</span></h1>
        <p>WELP is a non-custodial Solana launchpad on Meteora DBC. It supports creator-owned token launches, verified-pool DBC trading and on-chain discovery. It does not control wallet keys or guarantee a token, pool, transaction or investment outcome is safe.</p>
      </header>

      <section className="wl-safety-alert">
        <AlertTriangle size={19} />
        <div><strong>Digital assets can lose all their value.</strong><p>Token discovery, on-chain metrics, authority checks and liquidity figures are information, not guarantees. Independently verify the mint, pool, token metadata and network before interacting with any asset.</p></div>
      </section>

      <section className="wl-safety-grid">
        {boundaries.map((item, index) => (
          <article className="wl-safety-card" key={item.title}>
            <span>0{index + 1}</span>
            <h2>{item.title}</h2>
            <p>{item.detail}</p>
          </article>
        ))}
      </section>

      <section className="wl-safety-release" aria-label="Getting started guide">
        <div className="wl-safety-release-icon"><CheckCircle2 size={19} /></div>
        <div>
          <div className="wl-safety-release-kicker">GETTING STARTED</div>
          <h2>Launch, explore, then trade</h2>
          <p>Connect a compatible Solana wallet, choose Blitz or Titan, prepare the token identity, pin its image and metadata to public IPFS, and review the live launch cost. WELP prepares a creator-owned PoolConfig and an atomic DBC pool-plus-positive-first-buy transaction. The app simulates the transaction; your wallet reviews and approves it. WELP checks the confirmed mint and pool after submission.</p>
          <p>After launch, Explore lists verified pools and token pages show on-chain activity. Mainnet DBC buys and sells are available only for verified, non-graduated WELP pools.</p>
          <p>Original creators can claim eligible DBC trading fees only for verified, non-migrated WELP pools. The configured WELP partner fee-claimer can claim partner DBC trading fees across verified, non-migrated WELP pools; this is separate from its pool-creation-fee allocation. Every action requires a complete fresh pool/config scan, a simulated exact Meteora SDK transaction, explicit wallet approval and a matching confirmed claim event. The expanded partner scope becomes live only after its protected Production release.</p>
          <p>WELP DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. That is configuration, not proof of a migrated DAMM v2 position or permanent lock. Meteora’s published Mainnet keeper lists a 10 SOL threshold for standard WSOL pools; WELP’s custom Blitz/Titan thresholds differ, and other conditional keeper eligibility is unverified. Do not assume automatic migration. WELP-managed manual migration and integrated DAMM v2 position-fee claims remain gated until separately implemented and verified against on-chain position/escrow accounts. Devnet migration evidence applies only to its tested pool.</p>
          <p><Link href="/launch">Launch a token</Link> · <Link href="/">Explore pools</Link> · <Link href="/system-status">Check live platform status</Link></p>
        </div>
      </section>

      <section className="wl-safety-release">
        <div className="wl-safety-release-icon"><LockKeyhole size={19} /></div>
        <div>
          <div className="wl-safety-release-kicker">CURRENT RELEASE</div>
          <h2>Some actions are gated</h2>
          <p><strong>Enabled:</strong> Creator-owned token launches and wallet-approved Mainnet DBC buys/sells on verified, non-graduated WELP pools.</p>
          <p><strong>Fee claims:</strong> Original-creator DBC fee claims are enabled only for eligible verified, non-migrated WELP pools. The reviewed source branch also enables partner DBC trading-fee claims for the configured WELP fee-claimer across verified, non-migrated pools, with exact wallet authority and event-based receipt checks; Production remains on the previous pilot until the branch is released.</p>
          <p><strong>Still gated:</strong> WELP-managed DAMM v2 migration submission and integrated DAMM v2 position-fee claims. A configured 50% partner / 50% creator permanent-lock allocation is not proof that a migrated position or escrow lock exists. Keeper eligibility for WELP’s custom Blitz/Titan thresholds remains unverified beyond Meteora’s published 10 SOL standard-WSOL threshold.</p>
        </div>
        <span className="wl-safety-readonly"><CheckCircle2 size={13} /> READ ONLY</span>
      </section>

      <section className="wl-safety-wallet-note">
        <KeyRound size={18} />
        <div><strong>Never share your recovery phrase.</strong><p>WELP staff, support channels and integrations do not need your seed phrase or private key. Anyone requesting them is not acting on behalf of this application.</p></div>
      </section>
    </main>
  );
}
