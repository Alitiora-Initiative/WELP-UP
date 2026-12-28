import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata = {
  title: 'WELP UP Whitepaper',
  description: 'Technical design, creator-owned launches, verified-pool Mainnet DBC trading, pool-creation and trading-fee claims, graduation boundaries and participant risks.',
  alternates: { canonical: '/whitepaper' },
  ...createWelpSocialMetadata({
    title: 'WELP UP Whitepaper',
    description: 'Technical design, creator-owned launches, verified-pool Mainnet DBC trading, pool-creation and trading-fee claims, graduation boundaries and participant risks.',
    path: '/whitepaper',
  }),
};

const chapters = [
  ['01', 'Executive summary', 'What WELP does, what is enabled and what remains restricted.'],
  ['02', 'Product boundaries', 'The difference between a launchpad interface, a protocol and a custodian.'],
  ['03', 'Meteora DBC explained', 'PoolConfig, VirtualPool, curve price, reserves, FDV and graduation.'],
  ['04', 'Blitz and Titan', 'Immutable profiles, supply constraints, FDV targets and anti-sniper schedules.'],
  ['05', 'Creator launch journey', 'Metadata, profile creation, quote, simulation, first buy and costs.'],
  ['06', 'Wallet authority and security', 'Exact transaction review, wallet signature, verification and fail-closed policies.'],
  ['07', 'Trading terminal', 'Verified-pool scope, live quotes, minimum output and graduated-pool restrictions.'],
  ['08', 'Fee economics', 'The 0.01 SOL pool-creation split and the separate DBC trading-fee split.'],
  ['09', 'Rewards and manual claims', 'Platform, creator and partner claim permissions, plus accounting limitations.'],
  ['10', 'Graduation and liquidity', 'DAMM v2 destination versus proof of a live Mainnet position and permanent lock.'],
  ['11', 'Application architecture and data', 'Solana, Helius, Pinata, market context and provider failure behavior.'],
  ['12', 'Current production evidence', 'The 28 December 2026 deployment and what its checks actually prove.'],
  ['13', 'Participant responsibilities', 'Practical guidance for creators, traders and fee claimants.'],
  ['14', 'Risks and glossary', 'The risks, non-guarantees and key terms every user should understand.'],
];

export default function WhitepaperPage() {
  return (
    <main className="terminal-page editorial-page whitepaper-page">
      <article className="editorial-article">
        <header className="editorial-hero">
          <div className="eyebrow"><i className="eyebrow-dot" /> OFFICIAL TECHNICAL PUBLICATION</div>
          <div className="editorial-meta"><span>VERSION 3.0</span><span>28 DECEMBER 2026</span><span>SOLANA / METEORA</span></div>
          <h1>WELP UP<span>!</span></h1>
          <p className="editorial-deck">An in-depth explanation of the WELP launchpad: the protocol it uses, the transactions it prepares, where fees go, what is claimable, what is not yet live, and what risks participants carry.</p>
        </header>

        <section className="editorial-notice" aria-label="Important product and risk notice">
          <div className="editorial-notice-icon"><ShieldCheckIcon /></div>
          <div>
            <strong>Read this before connecting a wallet or signing</strong>
            <p>WELP UP is a non-custodial software interface, not a bank, broker, custodian, investment adviser, market maker or independent security auditor. A successful deployment does not guarantee every transaction path or wallet. DBC buys and sells are enabled only for verified, non-graduated WELP pools. Original creators can claim eligible DBC trading fees. The configured WELP platform wallet can manually claim the 0.009 SOL share of eligible 0.01 SOL pool-creation fees. The configured WELP partner wallet can manually claim DBC trading fees across fully discovered, verified and non-migrated WELP pools; check live `/api/status` for the deployed claim scope. WELP-managed Mainnet DAMM v2 migration and integrated position-fee claims are disabled. Tokens can lose all value, liquidity can be insufficient, and confirmed blockchain transactions are generally irreversible.</p>
          </div>
        </section>

        <section className="editorial-section editorial-contents">
          <div className="editorial-section-heading">
            <div><span className="editorial-section-number">CONTENTS</span><h2>What this paper explains</h2></div>
            <span className="editorial-muted">14 chapters</span>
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
          <span className="editorial-section-number">01 / EXECUTIVE SUMMARY</span>
          <h2>Launch on-chain. Inspect the state. Keep the wallet in control.</h2>
          <p>WELP UP is a Solana launchpad built around Meteora Dynamic Bonding Curve (DBC). It gives creators a workflow to prepare public token metadata, configure creator-owned launch parameters and create a DBC pool. It gives traders a directory and trade terminal for verified WELP pools. It gives creators and the WELP platform fee-claimer separate views of fee state read from Meteora accounts.</p>
          <p>Meteora&apos;s deployed program owns the curve. WELP does not run a private replacement market or custody the SOL and tokens used by the pool. The application reads PoolConfig and VirtualPool accounts, prepares approved actions with pinned SDKs, simulates the exact transaction, explains the estimated cost, and asks the user&apos;s connected wallet to sign.</p>
          <div className="editorial-principle-grid">
            <article><strong>Creator launches</strong><p>Enabled in the Mainnet application. One Trust Wallet launch plus atomic first buy was confirmed on 18 December 2026. That receipt proves one path only, not every wallet or failure scenario.</p></article>
            <article><strong>DBC buys and sells</strong><p>Enabled for verified, non-graduated WELP pools only. Each transaction requires a fresh quote, simulation and explicit wallet approval.</p></article>
            <article><strong>Creator claims</strong><p>Enabled for the original on-chain creator of a verified, non-migrated WELP pool, subject to live state and transaction policy checks.</p></article>
            <article><strong>Platform claims</strong><p>The configured WELP platform wallet can manually claim WELP&apos;s 0.009 SOL share of an eligible 0.01 SOL pool-creation fee.</p></article>
          </div>
          <p>The configured WELP partner fee-claimer can manually claim partner DBC trading fees across completely discovered, verified and non-migrated WELP pools. The authorised platform wallet can separately claim WELP pool-creation allocations. WELP&apos;s own Mainnet DAMM v2 migration submission and integrated DAMM v2 position-fee claims remain disabled. These are separate feature boundaries, not synonyms for the DBC trading or platform pool-creation claim paths.</p>
        </section>

        <section className="editorial-section" id="chapter-02">
          <span className="editorial-section-number">02 / PRODUCT BOUNDARIES</span>
          <h2>WELP is an interface to public protocol state, not the protocol itself.</h2>
          <div className="editorial-detail-list">
            <div><strong>What WELP provides</strong><p>Verified WELP pool discovery, token details, on-chain DBC telemetry, public metadata preparation, creator-owned launch transactions, eligible pre-graduation DBC trading, wallet portfolio reads and role-specific fee ledgers.</p></div>
            <div><strong>What Meteora provides</strong><p>The deployed DBC program and the on-chain bonding-curve behavior. DAMM v2 is the configured post-graduation destination on the current WELP profiles.</p></div>
            <div><strong>What the wallet provides</strong><p>The user&apos;s keys and approval. WELP never requests a seed phrase or private key and never signs a transaction for the user.</p></div>
            <div><strong>What WELP does not promise</strong><p>Buyers, volume, liquidity, price appreciation, token legitimacy, guaranteed exits, third-party wallet listings, permanent Mainnet liquidity locks or guaranteed protocol execution.</p></div>
          </div>
          <p>A metadata upload is only public content storage. It does not mint a token or create a pool. A pool listing means that a pool passed the current discovery checks; it does not mean the asset is safe or liquid. A chart or FDV is not a guaranteed sale price.</p>
        </section>

        <section className="editorial-section" id="chapter-03">
          <span className="editorial-section-number">03 / METEORA DBC EXPLAINED</span>
          <h2>The curve, not the picture, determines the on-chain market state.</h2>
          <p>A DBC pool is configured by a PoolConfig and holds live state in a VirtualPool account. The config defines the curve profile and important fee/migration parameters; the pool account records the active pool&apos;s reserves, price, fee state and migration state.</p>
          <div className="editorial-detail-list">
            <div><strong>PoolConfig</strong><p>An immutable set of launch parameters. Supply, decimals and the curve/fee profile are not a mutable form that can be freely changed after initialization.</p></div>
            <div><strong>VirtualPool</strong><p>The live DBC pool account. It is decoded and checked against the expected Meteora program owner and PoolConfig relationship.</p></div>
            <div><strong>Reserves</strong><p>The actual base/quote balances held by the pool. The quote reserve is important for migration progress and is not the same thing as FDV.</p></div>
            <div><strong>Q64.64 price</strong><p>The DBC program stores a fixed-point square-root price. WELP derives a display price from the decoded integer and token decimal scales.</p></div>
            <div><strong>FDV</strong><p>Fully diluted valuation uses total supply and a price. It is not circulating market capitalisation, cash raised, pool liquidity or the amount a holder will receive when selling.</p></div>
          </div>
          <p>Pool progress is measured against the config&apos;s quote-reserve threshold. A tier&apos;s graduation FDV target and its SDK-derived quote-reserve threshold are different quantities. The interface must not label one as the other.</p>
        </section>

        <section className="editorial-section" id="chapter-04">
          <span className="editorial-section-number">04 / BLITZ AND TITAN</span>
          <h2>Two immutable launch profiles with distinct curve targets.</h2>
          <div className="editorial-detail-list">
            <div><strong>Blitz</strong><p>18 SOL initial FDV target, 35 SOL graduation FDV target, and a 14.617236932 SOL quote-reserve threshold. Creator-selected positive whole-token supply is supported up to 1,000,000,000 tokens.</p></div>
            <div><strong>Titan</strong><p>28 SOL initial FDV target, 85 SOL graduation FDV target, and a 30.995538807 SOL quote-reserve threshold. The supply is fixed at 1,000,000,000 tokens.</p></div>
            <div><strong>Decimals</strong><p>DBC base-token decimals must be 6, 7, 8 or 9. The pinned Meteora SDK/program profile does not support 1–5 decimals. SOL/WSOL quote decimals are 9.</p></div>
            <div><strong>Anti-sniper schedule</strong><p>The current schedule begins at 99%, lasts 1–5 minutes, uses linear or exponential decay, and has a creator-selected ending cap from 1% to 5%. The ending cap is not necessarily the fee charged to every trade during the decay window.</p></div>
          </div>
          <p>The partner-owned Blitz and Titan Mainnet PoolConfigs are already finalized and permanently closed to repeat initialization. They are not automatically reusable by creators. A creator uses a creator-owned config whose owner and full immutable profile match that creator&apos;s selection exactly.</p>
        </section>

        <section className="editorial-section" id="chapter-05">
          <span className="editorial-section-number">05 / CREATOR LAUNCH JOURNEY</span>
          <h2>Metadata, configuration and pool creation are separate steps.</h2>
          <ol>
            <li><strong>Prepare metadata.</strong> The creator provides name, ticker, description, logo and optional social URLs. The image is uploaded through a short-lived Pinata URL and metadata JSON is pinned to public IPFS.</li>
            <li><strong>Choose the immutable profile.</strong> The creator selects Blitz or Titan and supported parameters. WELP searches for a matching creator-owned PoolConfig and only reuses an exact on-chain match.</li>
            <li><strong>Create a PoolConfig when needed.</strong> WELP fetches current rent, obtains the exact message fee, simulates the transaction and displays the payer and debit before wallet approval.</li>
            <li><strong>Create the pool and first buy atomically.</strong> The current Mainnet path requires a positive creator-selected initial-buy SOL amount. Pool-only/no-buy creation is not supported in this release.</li>
            <li><strong>Verify the result.</strong> WELP confirms the transaction and reads the mint and pool back from Solana before reporting the launch as complete.</li>
          </ol>
          <p>The first-buy SOL is market capital used to purchase tokens. It is not WELP&apos;s fee and can lose value. Metadata publication alone does not execute any blockchain transaction.</p>
          <h3>Costs that must be kept separate</h3>
          <ul>
            <li>Creator-owned PoolConfig rent, when a new config is required.</li>
            <li>Applicable mint, pool, vault, token-account and metadata-account rent.</li>
            <li>The fixed 0.01 SOL DBC pool-creation fee.</li>
            <li>The separate Metaplex Token Metadata protocol fee for the standard SPL metadata path.</li>
            <li>The creator&apos;s positive first-buy amount.</li>
            <li>Solana network transaction fees.</li>
          </ul>
          <p>Rent and network fees are fetched for the actual account sizes and exact transaction message. Do not use the historical partner-config initialization expense as a quote for a creator&apos;s new config. The connected wallet&apos;s live cost quote is the relevant approval document.</p>
        </section>

        <section className="editorial-section" id="chapter-06">
          <span className="editorial-section-number">06 / WALLET AUTHORITY AND SECURITY</span>
          <h2>The server never becomes the user&apos;s signer.</h2>
          <div className="editorial-principle-grid">
            <article><strong>Wallet control</strong><p>The user controls the wallet and decides whether to sign. WELP never asks for recovery phrases or private keys.</p></article>
            <article><strong>Server-side secrets</strong><p>Helius and Pinata credentials are server-only service credentials, not wallet signing keys. They must never be exposed as browser variables.</p></article>
            <article><strong>Exact transaction</strong><p>WELP simulates the exact message that is reviewed. Action-specific policies reject unexpected instructions, programs, accounts and signers.</p></article>
            <article><strong>Receipt verification</strong><p>Success is reported only after a confirmed signature and a read-back of the relevant pool, token or wallet balance.</p></article>
          </div>
          <p>Every enabled transaction should have a fresh quote, exact simulation, plain-language cost and outcome summary, explicit wallet approval, signature verification and on-chain read-back. A simulation is not a transaction receipt. A timeout is not proof of failure. When a submission is uncertain, inspect its signature before retrying.</p>
          <p>Some claim paths require Wallet Standard <code>signTransaction</code> so the reviewed signed message can be inspected. A sign-and-send-only wallet may not satisfy that route&apos;s safety requirements. Connecting a wallet does not prove that every signing action is supported by that provider.</p>
        </section>

        <section className="editorial-section" id="chapter-07">
          <span className="editorial-section-number">07 / TRADING TERMINAL</span>
          <h2>Only verified, active WELP DBC pools can use this DBC route.</h2>
          <p>The <code>/trade</code> page is not an unrestricted token swap form. It lists pools that passed WELP PoolConfig discovery and live pool checks. The DBC path accepts only verified, non-graduated pools. A historical mint or an external price card is not enough to make a pool tradable.</p>
          <p>Each buy or sell obtains a fresh Meteora quote and shows the relevant input, expected output, minimum output, slippage, price impact, quote age/expiry, network fee and any required token-account rent. The exact transaction is simulated before the wallet prompt. After approval, WELP checks confirmation and the wallet&apos;s token/SOL balance change.</p>
          <p>Once a pool has migrated, the DBC swap path rejects it. WELP does not currently offer an integrated DAMM v2 swap route or a guaranteed Jupiter Swap API fallback for graduated pools. Jupiter Price API data is read-only market context; it is not an executable route.</p>
          <p>The first creator launch receipt includes a bundled first buy. That is not the same as independent proof of subsequent buys, partial sells and full sells on multiple wallets/devices. The code path is enabled, but those broader verification tasks remain open.</p>
        </section>

        <section className="editorial-section" id="chapter-08">
          <span className="editorial-section-number">08 / FEE ECONOMICS</span>
          <h2>Pool-creation fees and trading fees are separate.</h2>
          <h3>Pool-creation fee</h3>
          <p>The configured DBC pool-creation fee is 0.01 SOL per eligible pool creation. It is allocated on-chain as follows:</p>
          <table>
            <thead><tr><th>Recipient</th><th>Share</th><th>Amount</th></tr></thead>
            <tbody>
              <tr><td>WELP platform fee-claimer</td><td>90%</td><td><strong>0.009 SOL</strong></td></tr>
              <tr><td>Meteora protocol</td><td>10%</td><td>0.001 SOL</td></tr>
              <tr><td>Total</td><td>100%</td><td>0.01 SOL</td></tr>
            </tbody>
          </table>
          <p>The WELP amount belongs to the configured platform fee-claimer, not the token creator. The public platform wallet is <code>Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr</code>. It is claimable manually from eligible verified pools after the on-chain claim status and transaction are checked.</p>
          <h3>DBC trading-fee allocation</h3>
          <p>The verified standard WELP trading-fee configuration allocates 20% of gross DBC trading fees to Meteora, and splits the remaining 80% equally between the original creator and WELP partner:</p>
          <table>
            <thead><tr><th>Recipient</th><th>Share of gross DBC fees</th></tr></thead>
            <tbody>
              <tr><td>Meteora protocol</td><td>20%</td></tr>
              <tr><td>Original token creator</td><td>40%</td></tr>
              <tr><td>WELP partner</td><td>40%</td></tr>
            </tbody>
          </table>
          <p>The creator percentage is read from the verified PoolConfig rather than assumed. The first-buy amount, network fees, account rent and any separate metadata protocol fee are not part of these DBC trading-fee allocations.</p>
        </section>

        <section className="editorial-section" id="chapter-09">
          <span className="editorial-section-number">09 / REWARDS AND MANUAL CLAIMS</span>
          <h2>Accrued is not the same as claimed.</h2>
          <div className="editorial-detail-list">
            <div><strong>Public WELP platform ledger</strong><p>Displays read-only WELP pool-creation allocation and claim status. Only the configured WELP platform fee-claimer wallet sees the associated claim controls.</p></div>
            <div><strong>Creator ledger</strong><p>Shows verified pools where the connected wallet is the original on-chain creator. That creator can manually claim eligible DBC trading fees while the pool remains on the DBC curve.</p></div>
            <div><strong>Partner trading-fee claims</strong><p>The exact configured WELP partner fee-claimer can manually claim partner DBC trading fees from fully discovered, verified, non-migrated WELP pools. The platform pool-creation-fee allocation is a separate action.</p></div>
            <div><strong>No automatic claiming</strong><p>No process runs in the background to claim fees or transfer SOL. Each claim needs a reviewed transaction and an authorised wallet signature.</p></div>
          </div>
          <p>Current accrued balances are read from the live on-chain pool account. Lifetime creator/partner allocations displayed from the cumulative DBC trading-fee metric and PoolConfig percentage are derived estimates: per-trade lamport rounding can create small differences from the actual accumulated balances. A confirmed claim receipt is matched to the specific Meteora DBC claim event and wallet balance reconciliation; WELP does not store a shadow off-chain balance. Solana Explorer links provide the public transaction history. After a claim, Rewards forces an uncached complete pool-feed read and hides balances/actions if that read fails.</p>
          <p>DBC fee-claim eligibility ends for the DBC claim path after graduation. Any future DAMM v2 position-fee collection requires its own position/escrow integration and release review.</p>
        </section>

        <section className="editorial-section" id="chapter-10">
          <span className="editorial-section-number">10 / GRADUATION AND LIQUIDITY</span>
          <h2>A configured lock is not a proven Mainnet lock.</h2>
          <p>WELP Blitz and Titan Mainnet PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked and zero vesting allocation. These are config values. They do not by themselves prove that a DAMM v2 pool, position NFTs, escrow accounts or locked liquidity have been created.</p>
          <p>Meteora&apos;s published standard WSOL keeper guidance lists a 10 SOL migration threshold. WELP uses custom 14.617236932 SOL (Blitz) and 30.995538807 SOL (Titan) quote-reserve thresholds. The standard published rule therefore does not establish automatic keeper eligibility for these custom profiles; other conditional keeper rules have not been verified. WELP&apos;s own Mainnet migration submission remains disabled.</p>
          <p>A funded Blitz migration was completed on Devnet in workflow <a href="https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027" target="_blank" rel="noreferrer">#50061480027</a>. The Devnet DAMM v2 pool and two positions were read back, permanent-lock fields were observed, and unlocked/vested liquidity was zero. This is a single Blitz Devnet test, not Mainnet evidence. Titan Devnet and Mainnet positions must not be inferred from it.</p>
        </section>

        <section className="editorial-section" id="chapter-11">
          <span className="editorial-section-number">11 / ARCHITECTURE AND DATA</span>
          <h2>On-chain state first; external data is labelled context.</h2>
          <div className="editorial-detail-list">
            <div><strong>Next.js, React and TypeScript</strong><p>Render the product and serve narrowly scoped same-origin APIs.</p></div>
            <div><strong>Solana Kit and Wallet Standard</strong><p>Connect the user&apos;s wallet and request explicit signing for permitted transactions.</p></div>
            <div><strong>Meteora DBC SDK</strong><p>Decode the deployed DBC account layouts and build DBC transactions using pinned dependency versions.</p></div>
            <div><strong>Helius RPC and DAS</strong><p>Discover PoolConfigs and pools, read state, obtain parsed transactions and resolve token display metadata. Credentials remain server-only.</p></div>
            <div><strong>Pinata</strong><p>Store public creator images and metadata JSON on IPFS. This content is publicly accessible.</p></div>
            <div><strong>Market context</strong><p>Jupiter Price API v3, DEX Screener and GeckoTerminal add separately labelled read-only market context. Their data does not overwrite DBC reserves or become an executable quote.</p></div>
          </div>
          <p>The live market/fee read model does not require an application database. Pool discovery uses complete cursor pagination and validates the matching configurations and pools. If RPC pagination fails or a relevant account cannot be validated, the application should show unavailable/incomplete data and hide dependent claims or totals, rather than fabricate an empty market.</p>
        </section>

        <section className="editorial-section" id="chapter-12">
          <span className="editorial-section-number">12 / CURRENT PRODUCTION EVIDENCE</span>
          <h2>What was checked on 28 December 2026.</h2>
          <p>The protected Production workflow <a href="https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840" target="_blank" rel="noreferrer">#52259701840</a> completed successfully for source SHA <code>9478c4be55c9ee56755af94e4074e3c600b67df1</code>. Vercel deployment <code>dpl_Y4ZHuiwwGrEoic19zdWigtp7A22z</code> reached READY and serves the <code>welpup.fun</code> alias.</p>
          <div className="editorial-detail-list">
            <div><strong>Live status API</strong><p><code>/api/status</code> returned HTTP 200, Mainnet and the exact deployed release SHA. Creator claims and platform pool-creation claims are enabled as separate scopes; global partner trading-fee claims remain disabled.</p></div>
            <div><strong>Live pool directory</strong><p><code>/api/pools</code> returned HTTP 200 with <code>state=operational</code>, one verified pool, complete cursor pagination, complete config discovery and no scan errors at the final check.</p></div>
            <div><strong>Temporary provider limit</strong><p>An earlier directory request returned HTTP 503 when Helius rate-limited an RPC operation. The application failed closed and a later retry recovered. This demonstrates the unavailable state, not immunity to outages.</p></div>
            <div><strong>Platform fee claim state</strong><p>The verified pool&apos;s partner pool-creation claim flag was false at the time checked, so the WELP 0.009 SOL share had not yet been claimed. The verification did not submit a claim transaction.</p></div>
          </div>
          <p>The broad status field <code>mainnetEnabled=false</code> is a legacy broad switch and is not the master switch for each separately gated feature. Read the feature-specific status fields. Also note that <code>creatorLaunchesEndToEndVerified=false</code> remains accurate: one successful creator receipt does not complete the wider wallet/device/failure-recovery test matrix.</p>
        </section>

        <section className="editorial-section" id="chapter-13">
          <span className="editorial-section-number">13 / PARTICIPANT RESPONSIBILITIES</span>
          <h2>Understand the action before approving it.</h2>
          <div className="editorial-detail-list">
            <div><strong>Creators</strong><p>Use truthful metadata and project claims, disclose supply/authority and allocation details, review the immutable profile and every cost line, and understand that the required first-buy capital is exposed to market risk.</p></div>
            <div><strong>Traders</strong><p>Verify mint, pool, network, reserves and quote expiry. Review minimum output, slippage and fees. Do not infer exit liquidity from FDV or an external market card.</p></div>
            <div><strong>Creator claimants</strong><p>Use the wallet that is the original on-chain creator. Confirm the pool is verified and has not migrated, then review proceeds, destination and transaction cost.</p></div>
            <div><strong>Platform fee-claimer</strong><p>Only the configured platform wallet can claim the WELP 0.009 SOL pool-creation allocation. Recheck each pool&apos;s on-chain claim flag before signing.</p></div>
            <div><strong>Everyone</strong><p>Never share seed phrases or private keys. Confirm the network and destination in the wallet prompt. If the transaction result is uncertain, inspect its signature before attempting it again.</p></div>
          </div>
        </section>

        <section className="editorial-section" id="chapter-14">
          <span className="editorial-section-number">14 / RISKS AND GLOSSARY</span>
          <h2>Digital assets can lose all value.</h2>
          <ul>
            <li><strong>Protocol risk:</strong> Meteora programs, account layouts, network conditions or protocol behavior may change or fail. WELP&apos;s checks are not an independent protocol audit.</li>
            <li><strong>Market risk:</strong> prices move, liquidity may be thin or absent, a large trade may move the curve and a holder may be unable to exit at a displayed price.</li>
            <li><strong>Creator and token risk:</strong> metadata and project statements can be inaccurate. Authority and holder indicators do not prove legitimacy.</li>
            <li><strong>Wallet risk:</strong> compromised devices, incorrect networks, malicious wallet prompts and mistaken approvals can result in irreversible loss.</li>
            <li><strong>Provider risk:</strong> RPC, indexers, storage providers and wallet providers can be delayed or unavailable. Partial data is not a complete market scan.</li>
            <li><strong>Liquidity-lock risk:</strong> configured DAMM v2 allocation is not proof of a Mainnet position, escrow or permanent lock.</li>
          </ul>
          <p><strong>Glossary:</strong> DBC means Dynamic Bonding Curve; PoolConfig is the immutable launch profile; VirtualPool is the live DBC pool account; FDV is total-supply valuation; quote-reserve threshold is the reserve amount used for migration progress; DAMM v2 is the configured migration destination; accrued fees are recorded in pool state; claimed fees are transferred only after a confirmed claim transaction.</p>
          <p>This is a technical product disclosure, not an investment offer, recommendation, guarantee, tax/legal advice or independent security audit. Obtain qualified advice where appropriate and commit only funds you can afford to lose.</p>
          <div className="editorial-bottom-actions">
            <Link href="/safety" className="primary-action">Review safety limits <ArrowUpRight size={14} /></Link>
            <Link href="/docs" className="home-outline-action">Read product documentation <ArrowUpRight size={14} /></Link>
            <Link href="/system-status" className="home-outline-action">Check live system status <ArrowUpRight size={14} /></Link>
            <a href="https://github.com/Alitiora-Initiative/WELP-UP/blob/main/WHITEPAPER.md" target="_blank" rel="noreferrer" className="editorial-source-link">Read source whitepaper <ArrowUpRight size={13} /></a>
          </div>
        </section>

        <footer className="editorial-document-footer">WELP UP! · Alitiora Initiative · Whitepaper v3.0 · 28 December 2026 · Digital assets can lose all value.</footer>
      </article>
    </main>
  );
}

function ShieldCheckIcon() {
  return <span aria-hidden="true">✓</span>;
}
