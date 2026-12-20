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
    title: 'Metadata preparation is not a launch',
    detail: 'The creator studio uploads an image and metadata JSON to public IPFS. It does not mint a token, create a DBC pool or request a transaction signature.',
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
        <p>WELP is a non-custodial interface for exploring Meteora DBC pools and preparing token metadata. It does not guarantee a token, pool, transaction or investment outcome is safe.</p>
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
          <p>Connect your Solana wallet, prepare a token launch and review the live cost quote. Your wallet simulates and approves the transaction. After launch, find verified pools in Explore; open a token page to review pool activity. Mainnet DBC buys and sells are available for verified, non-graduated WELP pools. Original creators can claim eligible DBC trading fees for verified, non-migrated WELP pools. General WELP partner claims remain limited to the exact single-pool admin pilot. WELP's DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target; this is configuration, not proof of a migrated DAMM v2 position. Meteora's published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools, while WELP's custom Blitz/Titan thresholds differ. Other conditional keeper eligibility has not been verified for these pools. WELP's own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification.</p>
          <p><Link href="/launch">Launch a token</Link> · <Link href="/">Explore pools</Link> · <Link href="/system-status">Check live platform status</Link></p>
        </div>
      </section>

      <section className="wl-safety-release">
        <div className="wl-safety-release-icon"><LockKeyhole size={19} /></div>
        <div>
          <div className="wl-safety-release-kicker">CURRENT RELEASE</div>
          <h2>Some actions are gated</h2>
          <p>Creator launches and Mainnet DBC buys/sells on verified, non-graduated pools use live quotes, simulation and wallet approval. Original-creator DBC fee claims are enabled for eligible verified, non-migrated WELP pools. General partner claims are disabled except for the exact single-pool admin pilot. WELP's DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target; this is configuration, not proof of a migrated DAMM v2 position. Meteora's published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools, while WELP's custom Blitz/Titan thresholds differ. Other conditional keeper eligibility has not been verified for these pools. WELP's own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification.</p>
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
