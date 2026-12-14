# WELP-UP launch tiers: Blitz and Titan

**Status:** exact Meteora SDK tier builders and Devnet certification profile; public launch signing remains disabled.
**Network:** Mainnet remains disabled. ACTIVE_CLUSTER is pinned to Devnet and MAINNET_DBC_CONFIG remains empty.

## 1. Primary tier mathematics

The primary model uses Meteora DBC's buildCurveWithMarketCap helper to derive the curve and quote-reserve migration threshold. With zero DBC migration fee, no locked token vesting and no leftover supply, the SDK derives the migration token-supply percentage from the square root of initial FDV divided by migration FDV.

| Profile | Initial FDV | Migration FDV | SDK migration supply | Quote reserve trigger | FDV/price climb |
|---|---:|---:|---:|---:|---:|
| Blitz — primary | 9.375 SOL | 150 SOL | 20% | **30 SOL** (30,000,000,000 lamports) | 16× |
| Titan — primary | 26.5625 SOL | 425 SOL | 20% | **85 SOL** (85,000,000,000 lamports) | 16× |

The 30 SOL and 85 SOL values are quote-token reserve migration thresholds, not market caps. The 150 SOL and 425 SOL values are the corresponding total-supply FDV targets at the migration price.

Optional tighter 9× mathematical alternatives are Blitz 13.333333… to 120 SOL and Titan 37.777777… to 340 SOL. They would imply 25% migration supply and 30/85 SOL quote triggers. These alternatives are not enabled presets and must independently pass exact SDK output assertions before being offered.

## 2. Supported token decimals and supply selection

Meteora DBC base-token decimals are **6, 7, 8 or 9**. Values 1–5 are not supported by the current DBC program/SDK. SOL/WSOL quote decimals remain 9.

- **Blitz:** creator-selected positive whole-token supply, up to 1,000,000,000 tokens; decimals 6–9.
- **Titan:** exactly 1,000,000,000 tokens; decimals 6–9.
- Zero supply, fractional whole-token supply and values greater than one billion are rejected.

The SDK builder writes selected decimals and pre-/post-migration raw supply into the immutable PoolConfig and calculates the price curve for that exact supply. Each distinct Blitz supply/decimal selection therefore needs its own matching immutable PoolConfig. A config built for one supply or decimal value must never be reused for another. The same applies to Titan's decimal choice.

This per-profile configuration adds an account-creation/rent cost beyond token mint, metadata and pool costs. The launch transaction must query Solana's getMinimumBalanceForRentExemption using the actual account size and include that amount in the wallet preview. Do not hardcode an old rent estimate or promise one universal config is free. The current Creator Studio offers a profile preview only; it does not provision these per-launch configs or enable pool creation.

## 3. 80/20 curve allocation versus 50/50 LP ownership

The 80%/20% figures refer to the curve's total token-supply distribution at migration: approximately 80% is sold through the bonding curve and 20% is reserved for the migrated DAMM v2 pool under the selected 16× market-cap pair, zero migration fee, no vesting and no leftover.

The separate DBC liquidityDistribution fields allocate migrated LP positions: 50% permanently locked for the partner and 50% permanently locked for the creator. This 50/50 LP allocation is not the curve token-supply split.

## 4. Shared economics encoded by the tier builder

- Native SOL/WSOL quote asset and QuoteToken fee collection.
- 0.01 SOL pool-creation fee, intended 0.009 SOL partner / 0.001 SOL Meteora protocol allocation.
- DBC trading fee starts at 20% and follows a 120 one-slot exponential scheduler with reduction factor 247. The resulting terminal fee is approximately 0.9945%, not mathematically exactly 1.00%.
- Meteora's protocol share is 20% of gross DBC trading fees. creatorTradingFeePercentage = 50 splits the remaining 80% equally: 40% of gross fees to creator and 40% to partner.
- DBC migration fee percentage is zero.
- DAMM v2 migration fee option is MigrationFeeOption.FixedBps100, the fixed 1.00% migrated-pool swap-fee tier.
- Migrated LP positions are configured 50% permanently locked to partner and 50% permanently locked to creator. The resulting DAMM v2 position/escrow must still be decoded before the product claims these locks are live.
- Token authority uses Meteora's immutable authority option; final mint and metadata authority states must be read from chain.

## 5. Exact SDK and on-chain verification

The implementation uses the Meteora SDK market-cap builder without manually overwriting its output. Unit tests require:

1. Blitz SDK migrationQuoteThreshold exactly 30,000,000,000 lamports.
2. Titan SDK migrationQuoteThreshold exactly 85,000,000,000 lamports.
3. SDK getPercentageSupplyOnMigration returns 20% for both primary 16× profiles.
4. Blitz supply variants and each supported decimal choice preserve the requested raw supply, decimal, curve and exact quote threshold.
5. Titan rejects any supply other than one billion.
6. SDK output selects FixedBps100 for DAMM v2, zero DBC migration fee, 50/50 LP split and the reviewed DBC fee schedule.

The on-chain Devnet verifier decodes the PoolConfig and compares its quote threshold, starting/migration prices, every non-empty curve point, token decimals, raw supply and fee settings against a freshly generated SDK profile. The API verifier independently computes FDV from decoded Q64.64 prices. A documentation target or builder-only unit test is not an on-chain match.

## 6. Devnet certification profile

The separate Stage 1 workflow tests the primary Blitz profile using one billion SPL tokens at six decimals. It creates or recovers a Devnet PoolConfig, launches a real test token with an atomic first buy, executes a follow-up buy and sell, claims partner and creator quote fees, validates live pool/detail/candles APIs, and constructs—but does not submit—a DAMM v2 migration transaction.

The workflow uses 0.005 Devnet SOL for its atomic buy and another 0.005 Devnet SOL for the follow-up buy. It requires at least 0.05 Devnet SOL. Devnet tokens have no Mainnet value; no Mainnet transaction or custom Rust program deployment is part of Stage 1.

The previous 35 SOL quote-threshold test PoolConfig is superseded and must not be reused for the new 30 SOL profile. The recovery logic skips any recognized older or other-tier config and creates/verifies the requested exact profile; it does not reuse a pool tied to a different config. This workflow fully exercises Blitz; Titan receives independent on-chain config verification but not yet a Titan token/pool trading lifecycle.

A STAGE 1 PASSED record appears in /coins only after on-chain lifecycle, API/candle, lint, typecheck, tests and production build all pass. The public record remains labelled Devnet/Test Only after Mainnet is later activated.

## 7. Mainnet release gates

Mainnet remains disabled until all of the following have been separately completed and reviewed:

1. The 30 SOL Blitz Devnet profile passes the full workflow and its genuine transaction proof appears in /coins.
2. The 85 SOL Titan SDK profile and separate on-chain Devnet PoolConfig pass exact verification. A Titan token/pool buy-sell/API lifecycle certification remains a separate required test before Mainnet.
3. Blitz custom supplies are tested at the minimum valid supply, a representative middle supply and the one-billion maximum for every supported decimal selection. Each test verifies its own immutable PoolConfig on-chain.
4. Mainnet PoolConfigs are independently initialized and decoded. Exact SDK parameters, curve points, decimals, supplies and fee settings must match the reviewed profiles.
5. DAMM v2 migration is exercised on Devnet to inspect actual LP position NFTs/escrows, fee ownership and lock state. The current Stage 1 workflow only builds the migration transaction; it does not submit it.
6. Browser wallet transactions are correctly simulated and signed by the connected wallet. Creator/partner claims and resulting balance deltas are verified.
7. Security, dependency, deployment and device/browser checks pass, followed by explicit operator approval.

Until those gates pass, keep ACTIVE_CLUSTER = 'devnet', MAINNET_DBC_CONFIG = '', and public launch, trading, claims and migration signing disabled.

## 8. Official Meteora references

- [Dynamic Bonding Curve program](https://github.com/MeteoraAg/dynamic-bonding-curve)
- [Dynamic Bonding Curve SDK](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk)
- [Meteora DBC configuration documentation](https://docs.meteora.ag/developer-guides/dynamic-bonding-curve/dbc-configuration)
- [Meteora DBC developer documentation](https://docs.meteora.ag/developer-guides/dynamic-bonding-curve)
