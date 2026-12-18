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

      <section className="wl-safety-release">
        <div className="wl-safety-release-icon"><LockKeyhole size={19} /></div>
        <div>
          <div className="wl-safety-release-kicker">CURRENT RELEASE</div>
          <h2>Read-only protocol access</h2>
          <p>Creator pool creation with first buy, and DBC buy/sell on verified non-graduated pools, are enabled with live quotes, simulation and wallet approval. Creator/partner fee claims and DAMM v2 migration submission remain disabled.</p>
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
