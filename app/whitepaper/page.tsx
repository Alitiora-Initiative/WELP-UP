import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata = {
  title: 'WELP UP Whitepaper',
  description: 'Technical design, creator-owned launches, verified-pool Mainnet DBC trading, on-chain data boundaries and release gates for WELP UP.',
  alternates: { canonical: '/whitepaper' },
  ...createWelpSocialMetadata({
    title: "WELP UP Whitepaper",
    description: "Technical design, creator-owned launches, verified-pool Mainnet DBC trading, on-chain data boundaries and release gates for WELP UP.",
    path: '/whitepaper',
  }),
};

const chapters = [
  ['01', 'Abstract', 'A non-custodial Solana launchpad using Meteora DBC and DAMM v2 migration telemetry.'],
  ['02', 'Non-custodial architecture', 'Connected-wallet authority, public on-chain reads, no database and no server-side signing keys.'],
  ['03', 'On-chain data model', 'PoolConfig validation, VirtualPool reserves, Q64.64 prices, mint supply, parsed trades and accrued fee state.'],
  ['04', 'Creator metadata', 'Image validation, short-lived Pinata signed uploads and Metaplex-style IPFS metadata.'],
  ['05', 'Target economics', 'Blitz 18→35 SOL FDV and Titan 28→85 SOL FDV, exact quote-reserve thresholds and creator-selected anti-sniper schedules.'],
  ['06', 'Graduation and liquidity', 'DAMM v2 migration state is distinct from verified permanent LP locking.'],
  ['07', 'Transaction release gates', 'Mainnet creator launches and verified-pool DBC buys/sells are enabled; original-creator DBC fee claims are enabled; partner claims and DAMM v2 migration/LP claims remain restricted.'],
  ['08', 'Risks', 'Smart-contract, liquidity, token, RPC, wallet and irreversible transaction risks.'],
];

export default function WhitepaperPage() {
  return (
    <main className="terminal-page editorial-page whitepaper-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> OFFICIAL TECHNICAL PUBLICATION</div>
          <div className="editorial-meta"><span>VERSION 2.2</span><span>20 DECEMBER 2026</span><span>SOLANA / METEORA</span></div>
          <h1>WELP UP<span>!</span></h1>
          <p className="editorial-deck">A non-custodial Solana launchpad interface built around Meteora Dynamic Bonding Curve state and staged DAMM v2 verification.</p>
        </header>

        <section className="editorial-notice" aria-label="Current product status">
          <div className="editorial-notice-icon"><ShieldCheckIcon /></div>
          <div>
            <strong>Current product status</strong>
            <p>Both shared partner-owned Blitz and Titan PoolConfigs are finalized on Mainnet and permanently closed to reinitialization. Creator-owned Mainnet PoolConfig and pool launch flows are distinct from the partner setup. Mainnet DBC buys and sells are enabled for verified, non-graduated WELP pools. Original creators can claim eligible DBC trading fees for verified, non-migrated WELP pools; general WELP partner claims remain restricted to the exact single-pool admin pilot. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. This is configuration, not proof of a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Other conditional keeper rules have not been verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification. This is a technical design document, not an investment offer or independent audit.</p>
          </div>
        </section>

        <section className="editorial-section editorial-contents">
          <div className="editorial-section-heading">
            <div><span className="editorial-section-number">CONTENTS</span><h2>Inside the paper</h2></div>
            <span className="editorial-muted">8 sections</span>
          </div>
          <div className="editorial-chapter-list">
            {chapters.map(([number, title, summary]) => (
              <a className="editorial-chapter" href={'#chapter-' + number} key={number}>
                <span>{number}</span>
                <span><strong>{title}</strong><small>{summary}</small></span>
                <span className="editorial-chapter-arrow">↗</span>
              </a>
            ))}
          </div>
        </section>

        <section className="editorial-section" id="chapter-01">
          <span className="editorial-section-number">01 / ABSTRACT</span>
          <h2>Launch on-chain. Inspect the state.</h2>
          <p>WELP UP is a non-custodial Solana launchpad interface built around Meteora Dynamic Bonding Curve (DBC) pools and DAMM v2 graduation. Its current release discovers configured DBC pools, reads reserves and fees from Solana RPC, derives prices from the published Q64.64 pool price, parses actual swap activity, prepares creator metadata and displays wallet-owned balances.</p>
          <p>A visible token card is not a trade. An IPFS metadata URI is not a mint or pool. A migration flag is not proof of permanent liquidity locking.</p>
        </section>

        <section className="editorial-section" id="chapter-02">
          <span className="editorial-section-number">02 / NON-CUSTODIAL ARCHITECTURE</span>
          <h2>The wallet remains the signing authority.</h2>
          <div className="editorial-principle-grid">
            <article><strong>Connected-wallet control</strong><p>WELP does not request seed phrases or wallet private keys. Creator launch transactions are approved inside the connected Wallet Standard provider; WELP verifies the reviewed message and required signatures before reporting success.</p></article>
            <article><strong>Server read-only boundary</strong><p>Helius server routes read Solana state and never hold a partner or creator signing key. Creator transactions are built in the browser and require explicit connected-wallet approval.</p></article>
            <article><strong>No database dependency</strong><p>Pool state, mint supply, wallet balances and transaction history are read from Solana RPC. No database is required for the current read model.</p></article>
            <article><strong>Fail closed</strong><p>Missing PoolConfig, RPC failures, invalid accounts and unknown authority state remain unavailable rather than being replaced with demo data.</p></article>
          </div>
        </section>

        <section className="editorial-section" id="chapter-03">
          <span className="editorial-section-number">03 / ON-CHAIN DATA MODEL</span>
          <h2>Pool telemetry comes from Solana.</h2>
          <div className="editorial-detail-list">
            <div><strong>Pool discovery</strong><p>The server verifies the configured Meteora DBC PoolConfig owner, discriminator, byte layout and supported launch profile, then discovers its matching VirtualPool accounts.</p></div>
            <div><strong>Price and valuation</strong><p>Spot price is derived from DBC Q64.64 square-root price using integer arithmetic. FDV uses actual mint supply; it is not circulating market capitalization. SOL/USD uses a public DEX Screener WSOL pair, and USD values remain unavailable if a valid liquid pair is missing.</p></div>
            <div><strong>Token identity</strong><p>Names, tickers and image references come from Helius DAS for the DBC mint addresses. Missing token metadata falls back to the mint address rather than an invented name.</p></div>
            <div><strong>Trade history</strong><p>Recent signatures are parsed and reconciled against base/quote vault token-balance deltas. Candles are built from actual trades. A zero-trade pool shows “Awaiting First Trade”.</p></div>
          </div>
        </section>

        <section className="editorial-section" id="chapter-04">
          <span className="editorial-section-number">04 / CREATOR METADATA</span>
          <h2>Prepare the token identity before a launch.</h2>
          <p>The creator studio validates PNG, JPEG, WEBP or GIF image details and token metadata. For images up to 5 MB it requests a short-lived Pinata signed URL restricted to the declared size and MIME type, then uploads the image directly from the browser to Pinata. The server pins Metaplex-style JSON with the existing server-only PINATA_JWT. The returned IPFS URI does not create a token mint or DBC pool.</p>
        </section>

        <section className="editorial-section" id="chapter-05">
          <span className="editorial-section-number">05 / TARGET ECONOMICS</span>
          <h2>Configuration targets are not deployment facts.</h2>
          <p>WELP has two immutable tier targets. Blitz starts at an 18 SOL initial FDV and targets 35 SOL graduation FDV, with an SDK-derived 14.617236932 SOL quote-reserve threshold. Titan starts at 28 SOL and targets 85 SOL graduation FDV, with a 30.995538807 SOL quote-reserve threshold. Blitz supply is creator-selected from 1 to 1,000,000,000 whole tokens; Titan supply is fixed at 1,000,000,000. Both support 6–9 base decimals. Each creator selects a 1–5 minute linear or exponential anti-sniper schedule starting at 99% and ending at an SDK-verified fee no higher than the selected 1%–5% cap.</p>
          <p>The per-pool launch fee is 0.01 SOL, split 0.009 SOL to the WELP partner and 0.001 SOL to Meteora. Meteora receives 20% of gross DBC trading fees; the remaining 80% is split equally, giving 40% of gross fees to the creator and 40% to WELP. Creator and partner DBC fee balances accrue during curve trading. Original creators can claim eligible fees from verified, non-migrated WELP pools; general WELP partner claims remain disabled except for the exact single-pool admin pilot. The actual verified PoolConfig always takes precedence over UI targets.</p>
        </section>

        <section className="editorial-section" id="chapter-06">
          <span className="editorial-section-number">06 / GRADUATION AND LIQUIDITY</span>
          <h2>Migration is not proof of a permanent lock.</h2>
          <p>WELP completed one funded Blitz migration on Solana Devnet in GitHub Actions run <a href="https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027" target="_blank" rel="noreferrer">#50061480027</a>. The resulting DAMM v2 pool exists and two positions were read back; their permanent-lock fields were observed with zero unlocked and zero vested liquidity. This confirms the tested Blitz Devnet migration path only. Titan has not been migrated in this test. It does not prove Mainnet keeper eligibility, create Mainnet DAMM v2 positions or verify Mainnet LP locks.</p>
          <p>A DBC migrated flag is not by itself proof of a permanent liquidity lock. Each resulting DAMM v2 pool, position and escrow account must be independently decoded before network-specific ownership or lock claims are made.</p>
        </section>

        <section className="editorial-section" id="chapter-07">
          <span className="editorial-section-number">07 / TRANSACTION RELEASE GATES</span>
          <h2>Creator launches are enabled; DBC buys and sells are enabled.</h2>
          <p>The creator flow can prepare and submit creator-owned Mainnet PoolConfigs and an atomic DBC pool-plus-first-buy transaction after a live cost quote, exact-message simulation and explicit wallet approval. The partner-only Admin page displays both finalized receipts, exact timestamps and itemized setup expenses; both setup controls are permanently disabled. Admin does not launch tokens. A Trust Wallet Mainnet creator launch and atomic first buy were confirmed on 18 December 2026; the receipt proves that transaction only, not every wallet/device combination or standalone follow-up trades.</p>
          <p>Mainnet DBC buys and sells are enabled for verified, non-graduated WELP pools. Original creators can claim eligible DBC trading fees from verified, non-migrated WELP pools; general partner claims remain disabled except for the exact single-pool admin pilot. WELP’s DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use custom 14.617236932 / 30.995538807 SOL thresholds, so that standard rule does not establish automatic migration. Other conditional keeper rules are not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled until the separate position/escrow evidence and claim flow are verified. A funded Blitz Devnet migration remains Devnet-only evidence; it is not Mainnet position or keeper proof. The 18 December creator-launch receipt is not a substitute for separate standalone buy/sell or broader wallet/device testing.</p>
        </section>

        <section className="editorial-section" id="chapter-08">
          <span className="editorial-section-number">08 / RISKS</span>
          <h2>Digital assets remain high risk.</h2>
          <p>Solana transactions may fail, be delayed or be irreversible once confirmed. Liquidity can be thin or disappear, prices can move sharply, token authorities and metadata can change, and wallets, providers, RPC infrastructure or smart contracts can fail or be compromised. Users may lose some or all assets. WELP does not guarantee execution, price, liquidity, returns, listings or capital protection.</p>
          <div className="editorial-bottom-actions">
            <Link href="/safety" className="primary-action">Review safety limits <ArrowUpRight size={14} /></Link>
            <Link href="/docs" className="home-outline-action">Read product documentation <ArrowUpRight size={14} /></Link>
            <a href="https://github.com/Alitiora-Initiative/WELP-UP/blob/main/WHITEPAPER.md" target="_blank" rel="noreferrer" className="editorial-source-link">Read source whitepaper <ArrowUpRight size={13} /></a>
          </div>
        </section>

        <footer className="editorial-document-footer">WELP UP! · Alitiora Initiative · Technical whitepaper · Digital assets can lose all value.</footer>
      </article>
    </main>
  );
}

function ShieldCheckIcon() {
  return <span aria-hidden="true">✓</span>;
}
