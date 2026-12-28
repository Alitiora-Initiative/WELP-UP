# WELP UP — Technical Whitepaper

**Publication:** Version 3.0  
**Status date:** 28 December 2026  
**Network:** Solana Mainnet Beta  
**Protocol:** Meteora Dynamic Bonding Curve (DBC), with DAMM v2 as the configured graduation destination  
**Product:** A non-custodial launchpad, verified-pool trading interface and on-chain fee visibility layer  
**Website:** https://welpup.fun  
**Source repository:** https://github.com/Alitiora-Initiative/WELP-UP

> **Pending 28 December 2026 fee-claim source update:** the review branch expands supported Mainnet DBC claims to the original creator and the configured WELP partner wallet, adds Meteora claim-event receipt verification and forces fresh balance reads after claims. The last verified Production deployment still has partner trading claims restricted to the one-pool pilot; the expansion is not live until the protected Production workflow publishes it.

> **Read this before using WELP.** WELP UP is software for preparing and interacting with public Solana transactions. It is not a bank, broker, custodian, market maker, investment adviser, audited protocol or guarantee of liquidity. A wallet connection does not make an asset safe. A displayed pool does not guarantee that it can be sold. A configured liquidity-lock allocation does not prove that a Mainnet position has been created or locked. You can lose all SOL and tokens you commit.

## 1. Executive summary

WELP UP is a non-custodial Solana launchpad built around Meteora's Dynamic Bonding Curve. It provides a creator studio for preparing token metadata and launching creator-owned DBC pools, a directory of verified WELP pools, a quote-first trading terminal for eligible pools, portfolio visibility and fee ledgers that read protocol state from the blockchain.

Meteora's deployed program owns the bonding-curve protocol state. WELP does not deploy a replacement curve or hold user funds in an application-controlled vault. WELP verifies the relevant PoolConfig and VirtualPool accounts, prepares transactions using pinned Meteora SDKs, simulates the exact transaction, explains the estimated cost and asks the user's connected wallet to sign. The wallet remains the authority that approves a transaction.

There are several distinct capabilities, and they must not be confused:

- **Creator launches:** enabled on Mainnet. A real Trust Wallet creator launch with an atomic first buy was confirmed on 18 December 2026. The receipt proves that one transaction path; it does not certify every wallet, device, rejection scenario or future launch.
- **DBC trading:** buys and sells are enabled for verified, non-graduated WELP pools. Each requires a fresh quote, exact-message simulation and wallet approval. Graduated pools are not traded through the DBC path.
- **Creator DBC fee claims:** enabled for the original on-chain creator of a completely discovered, verified and non-migrated WELP pool.
- **WELP platform pool-creation-fee claims:** enabled across verified WELP pools, but only the configured WELP platform fee-claimer wallet can initiate them. Claims are manual and require an exact transaction review and explicit wallet signature.
- **WELP partner DBC trading-fee claims:** enabled in the reviewed source branch for the exact configured WELP platform wallet across fully discovered, verified and non-migrated WELP pools. The last verified Production deployment still has the one-pool pilot only; this expansion is pending release.
- **WELP-managed Mainnet DAMM v2 migration submission and integrated DAMM v2 position-fee claims:** disabled. The DBC configurations select DAMM v2 as the destination, but the Mainnet migration/position/escrow state is not yet independently proven by WELP.

This division is intentional. Enabling one transaction type does not enable another.

## 2. What WELP is — and what it is not

### What the product does

WELP provides a focused interface around a defined set of Meteora DBC launch configurations. It discovers pools associated with verified WELP PoolConfigs, decodes their on-chain state, presents source-labelled market context, helps creators publish public metadata, prepares approved launch and trading transactions, and shows fee telemetry.

The product includes:
- A launchpad and pool directory.
- Token detail pages with DBC reserves, curve progress, price and parsed swap activity.
- A creator studio for token metadata and creator-owned PoolConfig setup.
- Atomic DBC pool creation plus a creator-selected first buy.
- A Mainnet DBC buy/sell terminal for eligible WELP pools.
- A wallet portfolio view for SOL and matching token accounts.
- Public platform-fee visibility and connected-wallet creator-fee visibility.
- Operational status and historical Devnet evidence pages.

### What WELP does not do

WELP does not:
- Custody SOL or tokens, hold seed phrases or hold creator/private signing keys.
- Sign transactions for users or run automatic background claims.
- Promise that a token will gain buyers, volume, liquidity, price appreciation or an exchange listing.
- Guarantee that a token can be sold at a displayed price.
- Turn a metadata upload into a token mint or pool.
- Replace Meteora's on-chain program or guarantee Meteora program behavior.
- Treat a configured migration destination as proof of a migrated pool or permanently locked liquidity.
- Offer a WELP-managed Mainnet DAMM v2 migration or integrated post-migration LP-fee claim flow in this release.
- Provide an unrestricted swap route for arbitrary tokens or a guaranteed post-graduation route.

The verified WELP pool set is the product's trading universe. A mint address appearing in an external market feed or an old test record is not enough to make it eligible for a WELP trade.

## 3. Protocol model: Meteora DBC and DAMM v2

### 3.1 Dynamic Bonding Curve

A Meteora DBC pool is an on-chain market whose price and token distribution evolve according to a configured bonding curve. A creator chooses a supported WELP launch profile. The profile is encoded in an immutable PoolConfig, and a pool created from that configuration stores its own live state in a VirtualPool account.

The DBC pool state includes such values as:
- The base-token mint and quote-token mint.
- The base and quote vaults and their reserves.
- The curve's square-root price value.
- The active fee schedule and its current fee state.
- Cumulative trading-fee telemetry and the creator/partner/protocol fee accumulators.
- The migration threshold and migration state.
- The pool creator and its associated configuration.

WELP reads this state from Solana RPC and decodes it using the pinned SDK/account layouts. It does not invent reserve values or use a price chart as the source of truth for execution.

### 3.2 Price, reserves and valuation

The on-chain DBC square-root price is represented in Q64.64 fixed-point form. WELP derives the displayed spot price from the decoded value and the token decimal scales. The displayed reserve balances are decoded from the pool vaults/state.

WELP distinguishes:
- **Spot price:** the current curve price implied by the on-chain DBC state.
- **Quote reserve:** the quote-token reserve in the pool.
- **Curve progress:** the progress measure relative to the configured migration quote-reserve threshold.
- **FDV:** a fully diluted valuation calculated using the total token supply and the selected price.
- **Circulating market capitalisation:** a different metric that WELP does not infer from total supply alone.

A displayed FDV is not the amount of SOL in the pool, not the creator's cash proceeds and not the amount a holder can realise by selling. A large order can move the curve, and a thin pool may not support a sale at the displayed spot price.

### 3.3 Graduation and destination

The Blitz and Titan Mainnet PoolConfigs select DAMM v2 as their configured migration destination. Their custom quote-reserve thresholds are **14.617236932 SOL for Blitz** and **30.995538807 SOL for Titan**. These are SDK-derived quote-reserve thresholds, not the corresponding FDV targets.

A pool's graduation/migration state and its resulting DAMM v2 positions are separate facts. The DBC migrated flag does not prove position ownership, escrow balances or permanent locking. WELP's Mainnet application does not currently submit its own DAMM v2 migration transaction or provide integrated DAMM v2 position-fee claims.

Meteora's published Mainnet guidance includes a 10 SOL threshold for standard WSOL keeper migration. WELP's custom thresholds do not match that published standard threshold. Meteora documents other conditional keeper rules, but WELP has not independently established that those conditions apply to each WELP profile. Therefore automatic Mainnet keeper eligibility must not be represented as guaranteed.

A separate funded Blitz migration was completed on Devnet. The resulting Devnet DAMM v2 pool and two positions were read back, and permanent-lock fields were observed with zero unlocked and zero vested liquidity. That is evidence for one Blitz Devnet test pool only. It is not Mainnet migration or lock evidence and does not enable a Mainnet feature.

## 4. Launch profiles: Blitz and Titan

The two WELP launch profiles use separate initial and graduation FDV targets, and the Meteora SDK derives their quote-reserve thresholds.

| Profile | Initial FDV target | Graduation FDV target | Quote-reserve threshold | Supply rule |
|---|---:|---:|---:|---|
| **Blitz** | 18 SOL | 35 SOL | 14.617236932 SOL | Creator-selected positive whole-token supply up to 1,000,000,000 |
| **Titan** | 28 SOL | 85 SOL | 30.995538807 SOL | Fixed 1,000,000,000 whole tokens |

Supported DBC base-token decimals are **6, 7, 8 or 9**. The Meteora SDK/program validation does not support 1–5 decimals in this product configuration. SOL/WSOL quote decimals are 9.

The launch-fee schedule starts at 99%. The creator selects a 1–5 minute schedule and either linear or exponential decay, with a selected ending-fee cap from 1% to 5%. The 1%–5% value is an ending cap, not a promise that every trade pays that fee; the live fee changes during the selected schedule and is determined by the configured Meteora fee scheduler.

### Immutable PoolConfigs

A PoolConfig is not a general reusable form. Supply, decimals, curve parameters and fee settings are encoded into the configuration. A creator-owned config can be reused only when the wallet owner and every relevant immutable setting match exactly. A changed profile or a different creator requires a distinct compatible config.

The shared WELP partner-owned Blitz and Titan PoolConfigs are already initialized and permanently closed to reinitialization. They are administrative partner configurations, not universal creator configurations. A creator launch uses a creator-owned PoolConfig: the creator is the payer and leftover receiver, while the configured WELP partner wallet is the fee claimer.

## 5. Creator journey and the actual launch transaction

### Step 1 — Prepare public metadata

The creator enters a token name, ticker, description, logo and optional social links. WELP validates the metadata and provides a short-lived, size- and MIME-restricted Pinata upload URL. The browser uploads the image directly to Pinata, then WELP pins the metadata JSON.

Metadata publication creates publicly accessible IPFS content. It does **not** create a mint, create a pool, buy tokens or guarantee that the metadata will be displayed by every wallet or indexer. Do not upload confidential or personal information.

### Step 2 — Select a profile

The creator selects Blitz or Titan and the profile parameters offered by the current interface. Those choices determine an immutable configuration. WELP searches for an exact creator-owned match; it must not silently reuse a config with different supply, decimals or schedule values.

### Step 3 — Review and approve the PoolConfig transaction

When a new creator-owned PoolConfig is needed, the application obtains a live cost quote, fetches current account rent, builds the exact Meteora SDK transaction, simulates it and displays the payer, account, network fee and rent before asking the creator's wallet to approve. A creator-owned configuration can be reused only after an exact on-chain profile match.

### Step 4 — Review and approve the pool plus first buy

The current Mainnet creator flow requires a positive, creator-selected first-buy SOL amount. Pool creation and this first buy are bundled atomically using Meteora's DBC create-pool-with-first-buy path. A pool-only/no-buy launch is **not** supported by the current release.

The first-buy amount is market capital used to buy the token. It is not WELP revenue and it is exposed to the token's market risk. It is separate from the WELP pool-creation fee, metadata protocol fee, rent and network fee.

Before the wallet prompt, WELP obtains a fresh quote, builds the exact transaction with the pinned SDK, simulates that transaction, reconciles the simulated payer debit and displays the cost categories and output information. The creator then approves the transaction in their own wallet. WELP verifies the signature and reads the resulting mint and pool accounts back from Solana.

### Creator launch cost categories

The exact amount depends on the selected immutable profile, account sizes and live network state. The UI must itemise rather than hide or combine the following:
1. Creator-owned PoolConfig rent, if a new configuration is needed.
2. Pool, mint, vault, token-account and metadata-account rent that applies to the selected launch.
3. The configured **0.01 SOL WELP DBC pool-creation fee**.
4. The separate Metaplex Token Metadata protocol fee identified by the current standard SPL metadata path.
5. The creator's positive initial-buy SOL amount.
6. Solana network transaction fees.

The 0.01 SOL pool-creation fee is not PoolConfig rent, not transaction fee and not the initial-buy capital. Exact rent and network fees must be fetched at runtime for the exact message. Historical initialization of WELP's shared partner-owned Blitz and Titan configs cost 0.0030382 SOL each (0.0030282 SOL rent plus 0.0000100 SOL network fee); those are historical WELP partner costs, not a second charge to creators and not a quote for a new creator config.

### Evidence boundary

A successful Trust Wallet Mainnet creator launch and bundled first buy was confirmed on 18 December 2026. The recorded mint is `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`, the pool is `Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ`, and the transaction is [recorded on Solana Explorer](https://explorer.solana.com/tx/2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE?cluster=mainnet-beta). This proves that recorded launch/first-buy path only. Broader wallet/device combinations, rejection and timeout recovery, and independent standalone buy/sell paths remain separate tests.

## 6. Non-custodial authority and transaction safety

### 6.1 Who controls the keys

The creator or trader's connected Solana wallet is the signing authority. WELP does not ask for a seed phrase, private key or wallet export. Server-side Helius and Pinata credentials are not wallet keys and are never exposed to the browser.

The browser builds user transactions using the pinned SDKs. Server routes read state, verify request scope, simulate or relay only narrowly approved signed transaction shapes when the relevant policy allows it. The server never signs on behalf of a user.

### 6.2 Review-before-sign sequence

For each enabled Mainnet transaction path, the intended sequence is:

1. Confirm the active cluster is Solana Mainnet Beta.
2. Re-read and validate the pool, config, mint and wallet roles that apply.
3. Obtain a fresh quote or exact cost estimate.
4. Build the transaction with the pinned Meteora SDK.
5. Simulate the exact transaction message.
6. Show the user the token/asset, amount, destination, minimum output or claim proceeds, rent and network cost, plus relevant slippage and expiry.
7. Request explicit wallet approval.
8. Validate the signed message against the approved transaction where that route requires it.
9. Confirm the signature on Solana and read the resulting state/balance back.
10. Report success only after the receipt and state change are verified.

A failed or ambiguous RPC response does not prove that a transaction failed. Inspect the exact signature and blockhash status before retrying; do not blindly resubmit an uncertain transaction.

### 6.3 Fail-closed transaction relays

A server relay is not a generic RPC tunnel. Each transaction action has an explicit policy describing allowed instruction/program shapes and accounts. Unexpected instructions, unknown programs, wrong accounts, unapproved signers or extra instruction data must be rejected. A user wallet signs; a relay can only forward an allowed, already-signed transaction. Claim and DBC trade policies are separate, so enabling one action does not broaden another.

Wallet capabilities vary. Some claim routes require Wallet Standard `signTransaction` so WELP can inspect the signed bytes; a sign-and-send-only provider may not satisfy that policy. Users should not assume every wallet extension or mobile handoff is supported merely because the wallet can connect.

## 7. Trading terminal

The `/trade` terminal is restricted to verified WELP pools. It is not an arbitrary mint swap box. The selected pool must be discovered under a validated WELP PoolConfig and pass current on-chain ownership, mint, quote-token and migration checks.

For each DBC buy or sell:
- WELP obtains a fresh Meteora quote for the chosen amount.
- The quote's minimum output, slippage bound, price impact and expiry are shown.
- Applicable network fee and token-account rent are included in the estimate.
- The exact transaction is simulated.
- The connected wallet explicitly approves the transaction.
- Confirmation and token/SOL balance changes are checked.

Mainnet DBC buys and sells are enabled only for verified, non-graduated pools. A migrated pool is rejected by the DBC swap route. DAMM v2 swaps for graduated pools and a Jupiter Swap API fallback are not enabled in this release. Read-only Jupiter Price API data, DEX Screener markets and GeckoTerminal OHLCV must not be mistaken for an executable quote.

One successful bundled creator first buy does not certify independent follow-up buys or sells. The live implementation is enabled, but standalone real-device buy/sell receipts and broader wallet/device testing remain open evidence tasks.

## 8. Fee model: two different fee systems

WELP has a pool-creation fee allocation and a DBC trading-fee allocation. They are separate protocol mechanisms, accrue differently and have different claim permissions.

### 8.1 Pool-creation fee

The configured Meteora DBC pool-creation fee is **0.01 SOL per eligible pool creation**.

| Recipient | Allocation | Amount per 0.01 SOL fee |
|---|---:|---:|
| WELP platform partner fee-claimer | 90% | **0.009 SOL** |
| Meteora protocol | 10% | **0.001 SOL** |
| Total | 100% | **0.01 SOL** |

The WELP portion is a platform pool-creation allocation. It is not a creator's DBC trading reward and does not go to the token's original creator. The configured fee-claimer is the public WELP platform wallet:

`Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`

For an eligible verified pool, the on-chain partner pool-creation claim flag indicates whether that WELP allocation has been claimed. The configured platform wallet can manually claim the WELP share through the Rewards interface after an exact quote, simulation and wallet review. WELP does not claim automatically and does not sign or transfer on behalf of the wallet.

### 8.2 DBC trading-fee allocation

The current WELP launch profile assigns 20% of gross DBC trading fees to Meteora. The remaining 80% is split equally between the token creator and WELP partner.

| Recipient | Share of gross DBC trading fees |
|---|---:|
| Meteora protocol | 20% |
| Original token creator | 40% |
| WELP partner | 40% |
| Total | 100% |

The creator/partner split is encoded in the PoolConfig and read per pool. WELP's current profiles use a 50% creator share of the post-protocol split, producing the 40% / 40% / 20% gross allocation described above. If a future config has a different decoded creator percentage, the dashboard must use that verified value rather than assuming all configs match.

These DBC fees can accrue while a pool is trading on the bonding curve. Accrual is not the same as claiming or receiving SOL. A user must pass the role-specific authorization checks and approve the claim transaction.

### 8.3 What each fee is not

Do not confuse:
- The 0.01 SOL pool-creation fee with PoolConfig or token-account rent.
- The 0.009 SOL WELP share with the creator's trading-fee allocation.
- The 0.001 SOL Meteora share with WELP income.
- The trading-fee percentage with the anti-sniper ending-fee cap.
- The creator's first-buy capital with a fee paid to WELP.
- Accrued fees with a completed wallet claim or net business revenue.

## 9. Rewards, claims and fee accounting

### 9.1 Public platform ledger

The Rewards page has a public read-only WELP platform ledger. It reads verified pool data and shows WELP's pool-creation allocation and its claim status. Claim controls are exposed only to the configured platform fee-claimer wallet. Visitors cannot claim the platform allocation.

At the 28 December 2026 production verification, the verified WELP pool `Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ` had a configured 0.01 SOL pool-creation fee and its partner pool-creation claim flag was `false`. Therefore the WELP share of **0.009 SOL had not yet been claimed** at that snapshot. No claim was submitted by this verification. The flag must be re-read before relying on this historical observation.

### 9.2 Creator-specific ledger

When a creator connects a wallet, the creator ledger includes only verified pools where that wallet equals the original on-chain creator. The creator may prepare a claim for eligible accrued DBC trading fees from a verified, non-migrated pool. The server independently verifies the creator role, the pool/config/mint, the positive claimable amount and the exact Meteora SDK transaction. The creator's wallet must sign.

### 9.3 Partner trading-fee claim boundary

The reviewed source branch enables WELP partner DBC trading-fee claims across completely discovered, verified and non-migrated WELP DBC pools. Only the exact configured `PARTNER_FEE_CLAIMER` can initiate the partner action; each pool, current fee balance, config authority, SDK transaction and wallet signature is independently checked. The prior one-pool pilot is disabled in this branch. The last verified Production release remains on the pilot until the protected deployment publishes and verifies the new flags. **This trading-fee claim is separate from the WELP pool-creation-fee claim**, which is also restricted to the configured platform wallet.

### 9.4 Current accrued values versus lifetime estimates

Current accrued creator and partner fee balances are decoded from the live on-chain pool state. They are the exact current accrued values reported by that state at the time of the read.

The Rewards page can also estimate lifetime creator/partner allocations from the cumulative DBC trading-fee metric and the verified PoolConfig percentage. Meteora's fee split is rounded at per-trade lamport precision, so a lifetime split derived from the cumulative total can differ by a few lamports from the actual accumulated creator and partner values. The interface and reports must identify such derived lifetime values as estimates, not as exact claim history.

WELP does not maintain an off-chain shadow balance. The Solana ledger remains the source of truth. During a claim, the client now requires one matching Meteora DBC claim event in the confirmed transaction and reconciles the event's gross SOL amount with the fee-payer balance delta, transaction fee and any newly created receiver ATA rent. The dashboard's lifetime-derived claimed amount remains an estimate, not a historical event total. Users can open the linked wallet and pool in Solana Explorer to inspect transaction history. A cumulative pool metric is not a substitute for an event-by-event claim ledger.

### 9.5 Claim process

A supported manual claim follows this sequence:
1. Verify the connected wallet and its role for the selected pool.
2. Confirm the pool is fully discovered and verified, the relevant on-chain claim flag/balance permits the claim, and the pool has not graduated where the DBC claim requires an active DBC pool.
3. Build the exact Meteora claim instruction using the pinned SDK.
4. Quote and simulate the transaction; show proceeds, destination, network cost, rent, refunds, net debit/funding gap and quote expiry.
5. Ask the authorised wallet to sign.
6. Verify the transaction receipt and destination balance change.

No background process claims fees. WELP never submits a claim without the appropriate wallet's explicit signature. A read-only checker or successful simulation is not a claim and is not permission to submit one.

DBC creator/partner trading-fee claims stop being available through the DBC claim path after pool graduation. DAMM v2 position fees, if any, require a separate position/escrow integration. WELP does not currently offer integrated DAMM v2 position-fee claims.

## 10. Architecture and data sources

### 10.1 Runtime components

- **Next.js, React and TypeScript:** public interface and server routes.
- **Solana Kit and Wallet Standard:** client wallet connection and transaction authorization.
- **Meteora DBC SDK:** PoolConfig/pool decoding and DBC transaction building.
- **Meteora CP-AMM SDK:** pinned dependency for the DAMM v2 integration work; its presence is not proof that a Mainnet migration or position-fee claim route is enabled.
- **Helius RPC and DAS:** server-side on-chain reads, parsed transactions and metadata discovery.
- **Pinata:** public IPFS image and metadata publishing.
- **DEX Screener, Jupiter Price API v3 and GeckoTerminal:** separately labelled read-only market context.

The current read model does not depend on an application database. It reads live blockchain and external provider data. No provider result is treated as more authoritative than the underlying on-chain account for pool state.

### 10.2 Pool discovery and allowlisting

The directory discovers WELP partner-owned configs from Solana using cursor-paginated Helius account discovery. It validates each candidate against Meteora program ownership, account discriminator/layout, fee-claimer, quote mint and the expected SDK-generated WELP profile. It then discovers and decodes VirtualPools under the verified config set.

The scan must be complete before the directory is labelled operational. If RPC pagination is interrupted, a matching candidate fails validation or a required account cannot be read, the response fails closed. The application must not silently label a partial scan as a complete pool universe or display synthetic empty results.

### 10.3 Price and market data boundaries

On-chain DBC reserves and price are used for curve state and transaction building. External price, pair and OHLCV data provide context only. These sources may select different venues, liquidity pools, timestamps or methodologies. A provider's price is not a WELP DBC quote, a guaranteed exit price or a protocol oracle.

### 10.4 Provider outages and stale data

RPC providers can rate-limit or return incomplete data. When discovery is unavailable or incomplete, WELP should return an explicit unavailable state and hide dependent totals, fee actions and ranking results rather than using partial data. A recovered request does not prove that the provider will always be available.

## 11. Current Mainnet production status — 28 December 2026

The protected deployment workflow completed successfully for source commit `9478c4be55c9ee56755af94e4074e3c600b67df1`. Vercel reported the production deployment READY and assigned the `welpup.fun` alias. The live `/api/status` returned HTTP 200 with the expected feature-specific flags and exact release SHA.

The live `/api/pools` endpoint was checked repeatedly. One request initially returned HTTP 503 after Helius rate-limited an RPC operation; the endpoint correctly marked discovery incomplete and failed closed. A subsequent check returned HTTP 200 with:
- `state: operational`;
- one verified pool;
- complete cursor pagination;
- complete PoolConfig discovery; and
- an empty `scanErrors` list.

The current status fields should be read individually. Before the fee-claim expansion is deployed, the live Production endpoint still reports the previous partner pilot scope:
- `mainnetClusterActive: true` — production is pinned to Mainnet Beta.
- `mainnetEnabled: false` — this is a legacy broad flag; it is not the master switch for the independently gated features below.
- `mainnetDbcBuysEnabled: true` and `mainnetDbcSellsEnabled: true` — DBC trading is enabled for verified, non-graduated WELP pools.
- `mainnetDbcCreatorFeeClaimsEnabled: true` — original creators may claim eligible DBC trading fees from verified, non-migrated WELP pools.
- `mainnetDbcPartnerCreationFeeClaimsEnabled: true` — the configured platform fee-claimer may manually claim WELP's pool-creation allocation from verified WELP pools.
- `mainnetDbcFeeClaimsEnabled: true` and `mainnetDbcPartnerFeeClaimsEnabled: true` — in the reviewed source branch, the configured partner wallet may claim partner DBC trading fees from verified non-migrated pools. Production remains false until the protected release; `mainnetDbcFeeClaimsPilotEnabled` is false in the branch.
- `creatorLaunchesEnabled: true` — the creator launch code path is enabled, but `creatorLaunchesEndToEndVerified: false` remains because the recorded first launch is not a full multi-wallet/device and failure-recovery certification.
- `mainnetDammV2ManualMigrationSubmissionEnabled: false` and `mainnetDammV2PositionFeeClaimsEnabled: false` — WELP's own Mainnet migration and integrated position-fee paths remain disabled.

This production snapshot is evidence of a successful deployment and a healthy pool scan at the time of the check, not a guarantee of continuous provider availability or every wallet's transaction compatibility. Consult the live status endpoints before signing any transaction.

## 12. How different users should approach the product

### Creators

Prepare truthful metadata, understand the immutable profile, review every cost category, understand that a positive first-buy amount is currently required, and inspect the exact token mint, pool, fees and transaction in the connected wallet. The creator remains responsible for token rights, supply/allocation disclosures, community statements, compliance and the risks of distributing a speculative asset.

### Traders

Verify the mint and pool address, network, reserves, curve progress, market depth and quote freshness. Review the minimum output and transaction cost. Do not assume a displayed FDV or external market price can be realised on a sale. Do not treat a pool that has graduated as eligible for DBC swaps.

### Original creators collecting DBC fees

Only the original on-chain creator of a verified non-migrated WELP pool may claim that pool's creator allocation. Connect the wallet that created the pool. Review the exact proceeds, destination and network cost before signing.

### WELP platform fee-claimer

Only the configured WELP platform wallet can claim the 0.009 SOL partner allocation from an eligible 0.01 SOL pool-creation fee. Claims are manual. Re-check the on-chain claim flag, quote and destination each time; a displayed accrued amount is not yet a wallet balance.

### Readers and community members

Use the whitepaper, current limits, live status and explorer links together. A marketing description, token image, social post, ranking or third-party market card is not a substitute for verifying the on-chain mint, pool and transaction history.

## 13. Risks, limitations and disclosures

**Smart-contract and protocol risk.** Meteora DBC and DAMM v2 are external on-chain programs. WELP's validation and transaction policies do not guarantee that those programs are bug-free or immune to exploits, upgrades, economic attacks or network conditions.

**Market and liquidity risk.** Token prices can move sharply, liquidity can be thin, large trades can move the curve, and there may be no buyer when a holder wants to sell. A quoted output is subject to the quote's expiry and transaction conditions. A successful swap does not guarantee a future exit.

**Token and creator risk.** A creator can provide misleading metadata, allocations or project claims. Mint/freeze authority status and token-account concentration should be inspected, but these indicators do not prove legitimacy or safety. Largest token accounts are not necessarily unique beneficial owners.

**Wallet and transaction risk.** A user can approve the wrong wallet request, sign on the wrong network, use a compromised device or misunderstand a transaction. Finalized transactions are generally irreversible. RPC timeouts can leave the submission status uncertain.

**Data and provider risk.** Helius, RPC, Pinata, external price providers, indexers and wallets can be unavailable, delayed or inconsistent. An unavailable result must not be interpreted as zero, and a partial scan must not be interpreted as a complete universe.

**Graduation and lock risk.** The configured DAMM v2 destination and a 50/50 permanent-lock allocation target do not prove Mainnet position creation or lock status. WELP-managed Mainnet migration submission and integrated position-fee claims remain disabled. The Devnet Blitz migration is not Mainnet evidence.

**Financial and legal risk.** Digital assets are speculative and may lose all value. This document is technical product disclosure, not an investment offer, investment recommendation, legal advice, tax advice or independent security audit. Users and creators should obtain their own qualified advice where appropriate.

## 14. Glossary

| Term | Meaning |
|---|---|
| **DBC** | Meteora Dynamic Bonding Curve protocol and its on-chain pool state. |
| **PoolConfig** | Immutable account defining a DBC launch profile and important pool parameters. |
| **VirtualPool** | The DBC pool account holding live reserves, price, fees and migration state. |
| **Quote token** | The asset used to buy/sell against the pool; WELP profiles use SOL/WSOL. |
| **FDV** | Fully diluted valuation calculated using total supply; not circulating market capitalisation or realised sale value. |
| **Quote reserve threshold** | Configured quote-token reserve amount used by the DBC graduation/migration mechanism; not the FDV target. |
| **Graduation** | The protocol lifecycle transition from the DBC curve toward the configured destination. |
| **DAMM v2** | Meteora's Dynamic AMM destination for migrated liquidity. |
| **Accrued fees** | Fee amounts recorded as currently accumulated in on-chain pool state. |
| **Claimed fees** | Fees transferred through a confirmed on-chain claim transaction. |
| **Platform pool-creation allocation** | The WELP partner share of the configured 0.01 SOL pool-creation fee; 0.009 SOL per eligible pool. |
| **Creator trading-fee allocation** | The original creator's share of DBC trading fees, currently 40% of gross fees for the standard WELP split. |
| **Simulation** | A Solana execution check of the exact transaction message before wallet approval; it is not final confirmation. |

---

**Document control:** Version 3.0 reflects code, configuration and live API observations checked on 28 December 2026. It is not a substitute for live pool reads, the connected wallet's own transaction review, or the individual documents linked from the repository's documentation index.