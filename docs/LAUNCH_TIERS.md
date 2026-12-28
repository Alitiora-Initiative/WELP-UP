# WELP-UP launch tiers: Blitz and Titan

**Release note — 28 December 2026:** the expanded partner trading-fee claim permission described in this reviewed source branch is pending CI, merge and a separately approved protected Production release. Verify the live `/api/status` release SHA and role-specific flags before treating it as available on `welpup.fun`.

**Specification:** original product FDV targets preserved. SDK-derived thresholds are acceptance values, not manually selected FDVs. The live application is Mainnet-only. Creator-owned PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled with live quotes and explicit wallet approvals. Verified non-graduated WELP DBC buys/sells are enabled. Creator DBC fee claims are enabled in the current source for each verified pool's original on-chain creator. WELP platform pool-creation-fee claims are separately enabled across verified pools for the configured platform wallet only (manual wallet review and approval for every pool). WELP partner DBC trading-fee claims are enabled for the configured partner wallet across verified, non-migrated WELP pools; the previous one-pool admin pilot is retired. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md for the full evidence boundary.
**Network:** `ACTIVE_CLUSTER` is `mainnet-beta`. Historical Devnet certification accounts and receipts are archive/test evidence only. The partner-owned Mainnet Blitz PoolConfig is finalized at `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`, and Titan is finalized at `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`; both are locked against repeat setup. The empty `MAINNET_DBC_CONFIG` and `MAINNET_TITAN_DBC_CONFIG` values are intentional: production discovers compatible partner-owned configs from Solana rather than depending on one manually pinned address.

## 1. Original FDV targets and Meteora SDK results

The WELP product specification defines total-supply fully diluted valuation (FDV) targets. Meteora's `migrationQuoteThreshold` is a separate quote-token reserve quantity; it must not be copied from the FDV number. The decoded PoolConfig reserve value is represented as `migration_quote_threshold`; it is a reserve amount, not a market-cap value.

The official SDK `getPercentageSupplyOnMigration` computes the migration-supply share from the square root of initial FDV divided by migration FDV, then applies migration-fee, vesting and leftover adjustments. This profile uses zero DBC migration fee, no locked vesting and no leftover supply.

| Tier | Initial FDV | Migration FDV | SDK migration supply | Curve-sale supply | SDK quote-reserve threshold |
|---|---:|---:|---:|---:|---:|
| **Blitz** | **18 SOL** | **35 SOL** | **41.7635340942%** | **58.2364659058%** | **14.617236932 SOL** (14,617,236,932 lamports) |
| **Titan** | **28 SOL** | **85 SOL** | **36.4653397730%** | **63.5346602270%** | **30.995538807 SOL** (30,995,538,807 lamports) |

The SDK-derived **14.617236932 SOL quote-reserve threshold for Blitz** and **30.995538807 SOL quote-reserve threshold for Titan** are outputs of `buildCurveWithMarketCap`, not independent FDV targets. These are reserve amounts, not independent FDV targets; the FDV targets are preserved from the product specification.

## 2. Token supply and supported Meteora decimals

- **Blitz:** creator-selected positive whole-token supply up to 1,000,000,000 tokens. Zero supply and values above the hard ceiling of 1,000,000,000 are rejected.
- **Titan:** exactly 1,000,000,000 tokens.
- **Meteora DBC base-token decimals:** 6, 7, 8 or 9. SOL/WSOL quote decimals remain 9.

The creator asked for decimal values 1 through 9. Current Meteora DBC program/SDK validation supports only **6–9**. The SDK `TokenDecimal` enum defines SIX, SEVEN, EIGHT and NINE, and its validator rejects values below 6. The user interface must not offer 1–5 as valid DBC choices.

Token supply and decimals are encoded into the immutable PoolConfig. Each distinct supply/decimal combination therefore requires a separate immutable PoolConfig; a config must not be reused for another token selection. A config built for one supply/decimal selection cannot be reused for another. The transaction must query `getMinimumBalanceForRentExemption` for the exact account size and include that cost before wallet approval.

Historical Devnet certification built and verified the standard Blitz and Titan immutable PoolConfigs and their test pools through explicit Devnet wallet approvals. The Mainnet creator browser now supports creator-specific config discovery/reuse and creation, plus atomic DBC pool creation with the first buy. Each creator transaction requires a live cost quote, simulation and explicit connected-wallet approval. The `/admin` workflow displays both finalized partner-owned receipts and permanently locks further Blitz and Titan setup. This shared partner configuration is distinct from each creator's immutable config.

## 2.1 Partner-owned and creator-owned PoolConfigs are different

The partner-owned tier PoolConfigs were initialized with the configured WELP partner wallet as payer, fee claimer and leftover receiver. **Blitz is finalized:** account `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`, transaction `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`, 16 December 2026 at 19:46:56 UTC (22:46:56 EAT), debit 0.0030382 SOL. **Titan is finalized:** account `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`, transaction `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`, 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT), debit 0.0030382 SOL. Do not prepare or approve another partner setup transaction for either tier.

The creator launch builder uses the connected creator as payer and leftover receiver, while retaining the configured WELP partner wallet as fee claimer. Its strict validator rejects a config whose leftover receiver is not the creator and checks the full immutable profile. Therefore a partner-owned admin config is not automatically reusable by an unrelated creator wallet.

A creator-owned config may be reused for another pool only if the same creator address owns it and every immutable field matches exactly, including tier, supply, decimals, anti-sniper duration, decay method, SDK-derived ending schedule and the other DBC parameters. A new creator address or different immutable profile requires a different config account. The creator, not WELP's partner wallet, pays the creator-specific config rent and the config transaction network fee.

The creator also pays the new pool's mint/vault/token-account/metadata rent, the 0.01 SOL WELP DBC pool-creation fee, the separate 0.01 SOL Metaplex Token Metadata creation protocol fee for standard SPL metadata, initial-buy capital and transaction network fees. The creator flow now simulates the exact config and atomic pool-plus-first-buy messages, enumerates every newly funded account, retrieves current rent minima, quotes the exact message fee and reconciles the payer's simulated debit before showing an approval screen. Existing creator-owned configs are reused only after a full on-chain immutable-profile match. Mainnet creator signing is enabled for compatible Solana wallets. One real-device Trust Wallet Mainnet creator launch and atomic first buy was confirmed on 18 December 2026; that receipt verifies the recorded launch/first-buy path only. Each signing request checks the active Mainnet account and wallet capability, simulates the exact transaction, displays its live costs, verifies the signed message and reads the created account back. Trust Wallet rejection, timeout and uncertain-submission recovery, standalone DBC buy/sell transactions, and compatibility across other devices/wallets remain separate checks; broad mobile compatibility is not yet certified.

For public discovery, verify that the pool directory discovers and validates creator-specific PoolConfig addresses safely. Do not simply accept every Meteora PoolConfig or every DBC pool. The listing system must verify WELP's required fee claimer, quote mint, fee schedule, migration settings, profile fields and creator ownership. An on-chain-valid pool that is not recognised by the WELP verified directory must not be advertised as a live WELP-listed coin.

## 3. Curve migration supply is not LP ownership

The SDK migration-supply percentages are different for Blitz and Titan because the FDV ratios differ. The remaining percentage is sold through the bonding curve. Do not describe either tier as an 80/20 supply split.

The separate intended migrated LP allocation is 50% permanently locked for the partner and 50% permanently locked for the creator, with zero unlocked allocation. These config percentages are not proof that DAMM v2 positions are already locked. The actual post-migration position and escrow accounts must be decoded before the UI claims a live lock.

## 4. Shared launch economics

- SOL/WSOL quote mint and QuoteToken fee collection.
- WELP charges 0.01 SOL per pool creation. Meteora's SDK/program split is fixed at 10% protocol (0.001 SOL) and 90% partner (0.009 SOL). This is a launch-time fee, separate from PoolConfig rent and DBC trading fees.
- Standard SPL token metadata is created through Metaplex Token Metadata `CreateMetadataAccountV3`, which has its own 0.01 SOL protocol creation fee. This fee is separate from WELP's 0.01 SOL DBC pool-creation fee and from the metadata account's refundable rent. The live quote itemizes the Metaplex fee separately and fails closed if the upstream fee changes.
- **Anti-sniper DBC base fee:** starts at **99%**. The creator selects a **1, 2, 3, 4 or 5 minute** timestamp-based duration, **linear or exponential** decay, and an ending-fee target from **1% to 5%** (1%, 1.5% and 2% presets, plus a custom value up to 5%). The scheduler uses a Meteora SDK-derived period frequency and reduction factor; exponential fixed-point rounding can differ by a few basis points, so WELP searches for a valid schedule whose actual terminal rate is never above the creator-selected cap and never below 1%. The decoded on-chain schedule is re-built and compared against the pinned SDK before the pool is accepted. Fee decay is based on elapsed time, not trading volume or slot count. The creator must enter a positive initial-buy SOL amount; it is included in the atomic `createPoolWithFirstBuy` launch transaction (without a referral account). The config enables Meteora's minimum-fee first-swap exception for that bundled first swap; subsequent trades do not receive that exception and follow the configured 99% decay schedule. A pool-only/no-buy launch is not supported.
- Meteora protocol takes 20% of gross DBC trading fees. `creatorTradingFeePercentage = 50` splits the remaining 80% equally: 40% of gross fees to creator and 40% to partner. Both creator and partner shares accrue on DBC trades before graduation; they do not require the coin to graduate. The partner can also claim its separate 90% pool-creation fee per pool.
- DBC migration fee percentages are zero.
- DAMM v2 migration fee option is `MigrationFeeOption.FixedBps100`, the fixed 1.00% (100 bps) migrated-pool fee tier. For fixed-fee options, the SDK leaves `migratedPoolFee.poolFeeBps` at its default zero; the selected enum is the fee tier.
- Token/update authority options use Meteora's immutable setting; actual mint and metadata authority states must still be read from chain.

## 5. Exact SDK and on-chain acceptance checks

Unit tests require `buildCurveWithMarketCap` to derive exactly:

- Blitz: quote threshold 14,617,236,932 lamports and migration supply approximately 41.7635340942% from 18 → 35 SOL FDV.
- Titan: quote threshold 30,995,538,807 lamports and migration supply approximately 36.4653397730% from 28 → 85 SOL FDV.
- Both profiles preserve exact pre-/post-migration raw supply across the tested supply and decimal combinations.
- Both profiles select the FixedBps100 DAMM v2 fee tier, zero DBC migration fee, QuoteToken collection, intended exponential schedule and 50/50 permanent LP settings.

The Devnet verifier fetches each PoolConfig from Meteora and compares fee claimer, quote mint, migration-fee option, quote threshold, start/migration prices, base-token migration threshold, raw supply, decimals and every liquidity curve point against a fresh SDK build. The public API also checks the configured Blitz profile. A documentation value or builder-only test is not evidence of an on-chain match.

## 6. Devnet certification scope

The 14 December 2026 Stage 1 certification created or recovered and field-by-field verified both Devnet PoolConfigs for one billion tokens at six decimals: Blitz `B8sk5nvDhN4hjMkiqeHijDuEVQX72dprzm2nQyqyuF84` and Titan `FYvj6o93qChSM8QJxxyRZLQxCZMQmfb46w61faMTx1PC`. The archived certification includes the signed pool-creation/first-buy, follow-up buy, sell, creator/partner fee-claim and live pool/detail/candles API lifecycle receipts for **both Blitz and Titan**. The exact pool, mint and tier identities are recorded for each. These are operator-run Devnet test transactions, not Mainnet launches or proof that every mobile/browser wallet has passed its own device-level release checks.

The prior Blitz lifecycle used an atomic 0.005 Devnet SOL first buy, a 0.005 Devnet SOL follow-up buy, a sell, partner/creator fee claims, live pool/detail/candles API checks and a constructed-but-not-submitted DAMM v2 migration transaction. The Titan-only workflow reused the passed Blitz record and performed no additional Blitz transactions; it created/reused a Titan test pool, bought, sold, claimed creator/partner fees, verified both tiers' API/candles, and constructed—but did not submit—the Titan migration transaction. It required at least 0.05 Devnet SOL.

**Revised Devnet test status:** the creator launch configuration caps the anti-sniper ending fee at 5% and enables Meteora's `enableFirstSwapWithMinFee` option for the atomic `createPoolWithFirstBuy` transaction. The operator reports that the revised Blitz and Titan Devnet lifecycle tests have passed. Do not rerun those tests as part of the remaining Mainnet checklist. The checked-in 14 December JSON archive contains the earlier receipts; it is historical evidence and must not be mistaken for the newer revised-profile transaction signatures.

**Revised re-certification workflow:** the current manual Stage 1 runner now uses a three-minute exponential timestamp schedule with the ending-fee cap tested at 5%, retains the 99% opening fee, requires the first-swap minimum-fee flag, and independently runs the full Blitz and Titan pool lifecycles. It skips superseded immutable configs rather than silently reusing them. It requires at least 0.12 Devnet SOL to exercise both tiers, including first buys, follow-up buys, sells, partner/creator claims, and verified pool/detail/candles APIs. The app source remains Mainnet-pinned; only the API smoke-test build temporarily selects Devnet and is restored before the branch is committed. The revised workflow has been prepared in source but its funded manual run has not yet produced new chain receipts.

The previous Devnet test config with a 35 SOL quote-reserve threshold is superseded. It is not the 35 SOL Blitz FDV target, and it must not be reused as the new profile.

## 7. Mainnet release gates

Creator token launches are enabled. The remaining Mainnet release checks are:

1. Keep the passed revised Blitz and Titan Devnet lifecycle evidence on `/devnet-evidence` as `DEVNET · TEST ONLY`; do not rerun those completed tests as a Mainnet blocker.
2. Both shared partner-owned Mainnet PoolConfigs, Blitz and Titan, are finalized and decoded. They are separate from each creator's own immutable config.
3. Each creator launch must verify or create an exact creator-owned PoolConfig, quote and approve the config transaction, then quote and approve one atomic pool-plus-first-buy transaction.
4. Verify creator-owned config discovery, `/api/pools`, token detail and portfolio directory ownership using real Mainnet accounts before describing public listing as verified.
5. Keep Mainnet DBC buys/sells enabled only for verified, non-graduated WELP pools; allow creator fee claims only to each verified pool's original creator; allow partner trading and pool-creation claims only to the configured WELP partner wallet. All claims require live state, exact SDK transaction validation and explicit wallet approval. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md for the full evidence boundary.
6. One real-device Trust Wallet creator launch and atomic first buy is confirmed (18 December 2026). Still verify standalone DBC buy/sell receipts, Trust Wallet rejection/timeout/uncertain-submission recovery, and at least one other mobile wallet before claiming broad mobile-wallet compatibility.
7. Continue security, dependency, deployment and responsive browser checks for each release.

The production app is pinned to `ACTIVE_CLUSTER = 'mainnet-beta'`. Keep `MAINNET_DBC_CONFIG = ''` and `MAINNET_TITAN_DBC_CONFIG = ''` empty as intentional discovery placeholders; the live runtime searches for and validates accounts whose fee claimer is the WELP partner wallet. Both Blitz and Titan are discovered and verified dynamically; partner setup is closed. Creator-owned token/pool launches use their separate quote-first wallet approval flow. Mainnet DBC buys/sells are enabled for verified, non-graduated WELP pools; creator DBC claims are enabled for each verified, non-migrated pool's original creator; partner DBC trading-fee and pool-creation-fee claims are enabled across verified pools for the configured WELP partner wallet. Mainnet DAMM v2 migration, LP claims, graduated-pool swaps and any custom Rust program deployment are not enabled.

## 8. Official references

- [Meteora DBC SDK](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk)
- [SDK token decimals and validators](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk/blob/main/packages/dynamic-bonding-curve/src/types.ts)
- [SDK market-cap curve builder](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk/blob/main/packages/dynamic-bonding-curve/src/helpers/buildCurve.ts)
- [Meteora DBC configuration documentation](https://docs.meteora.ag/developer-guides/dynamic-bonding-curve/dbc-configuration)
