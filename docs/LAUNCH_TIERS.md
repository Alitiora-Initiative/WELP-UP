# WELP-UP launch tiers: Blitz and Titan

**Status:** Mainnet product specification — not deployed or enabled.  
**Network:** Mainnet remains disabled. The current application is pinned to Devnet while Stage 1 certification is completed.

This document records the founder's corrected tier definitions. It intentionally separates the product's graduation **market-cap / FDV target** from Meteora's on-chain **quote-reserve migration threshold**. Those values are not interchangeable.

## 1. The two intended Mainnet tiers

| Setting | Blitz | Titan |
|---|---:|---:|
| Graduation market-cap target | **35 SOL FDV** | **85 SOL FDV** |
| Token supply | Creator-selected nonzero supply, subject to Meteora's minimum, capped at **1,000,000,000** | Fixed **1,000,000,000** |
| Token decimals | 6 (target) | 6 (target) |
| Initial valuation carried forward from the original blueprint | 18 SOL FDV (recalculate and verify) | 28 SOL FDV (recalculate and verify) |
| Quote asset | WSOL (target) | WSOL (target) |
| DBC graduation destination | Meteora DAMM v2 | Meteora DAMM v2 |

A supply of zero is not a valid token. The Blitz input must reject zero and any amount that fails Meteora's minimum-base-supply validation, while enforcing a hard ceiling of 1,000,000,000 tokens. The SDK documents that pre-migration supply must cover the minimum base supply with buffer and post-migration supply must cover it without buffer, so the actual lower bound depends on the selected curve. The launch UI must display the selected supply and exact resulting valuation before wallet approval.

Titan uses the standard one-billion-token supply. Its 85 SOL target is a market-cap / fully diluted valuation target, not an 85 SOL quote-reserve target.

The 18 SOL Blitz and 28 SOL Titan starting valuations are carried forward from the original product blueprint. They remain design targets until the curve maths, generated PoolConfig values and live Devnet quotes independently confirm them.

## 2. The critical Meteora distinction

Three quantities must remain separately named throughout code, API responses and UI:

1. **Token supply:** the number of tokens issued for the launch, expressed in whole tokens and raw base units.
2. **Market cap / FDV:** token price multiplied by the selected total token supply. Where the total supply is known and fixed, the public UI must label this as FDV (fully diluted valuation), not circulating market capitalization.
3. **Migration quote-reserve threshold:** the amount of quote asset held in the DBC virtual pool that triggers graduation.

Meteora's DBC `migration_quote_threshold` is a quote-token reserve threshold. It is not a market-cap value. The Meteora SDK's `buildCurveWithMarketCap` accepts token supply, initial market cap and migration market cap, then derives the curve, migration price and quote threshold from those inputs. A UI or API must never display the quote-reserve threshold as the graduation market cap.

Official references:
- [Meteora Dynamic Bonding Curve program](https://github.com/MeteoraAg/dynamic-bonding-curve)
- [Meteora Dynamic Bonding Curve SDK](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk)

## 3. Blitz custom-supply feasibility gate

Blitz is intended to let each creator select a supply up to one billion tokens while targeting 35 SOL FDV at graduation. That combination needs a specific implementation decision before the Mainnet config is built.

The Meteora SDK's market-cap curve builder takes `totalTokenSupply` as an input. When fixed token supply is configured, the generated PoolConfig carries pre- and post-migration supply values. The migration price and curve are also encoded in the PoolConfig. A single immutable configuration with one fixed supply and one fixed curve does not automatically preserve the same FDV for every different per-coin supply.

Before Mainnet, engineering must prove one supported path:

- **Variable-supply profile:** leave fixed supply unset only if the current Meteora DBC program/SDK supports the desired creator-supplied mint flow, then verify how the on-chain curve and migration valuation behave for each actual mint supply; or
- **Supply-specific curve/config profile:** build and verify a curve whose migration price is calculated for the selected supply, and establish how the required immutable partner configuration is created and selected for each launch without unsafe or uneconomic configuration churn.

The final design must be tested against actual SDK quotes and Devnet transactions for multiple supply values, including the minimum allowed by Meteora, a middle value and the one-billion maximum. Each quote must show token supply, start price, migration price, expected FDV, migration quote-reserve threshold and estimated creator launch cost.

Until one path is demonstrated, Blitz must not advertise arbitrary custom supply with a guaranteed 35 SOL graduation FDV. Do not use a client-side formula to imply that an immutable on-chain curve can change per token.

## 4. Titan fixed-supply profile

Titan is the simpler profile: one billion tokens at six decimals and an 85 SOL graduation FDV target. The final SDK build must calculate and verify the start price, migration price, curve liquidity points and resulting quote-reserve threshold for the specified starting and graduation FDV targets.

A separate Titan PoolConfig is required if the desired Titan curve differs from Blitz. The UI must not present Titan as available until its Mainnet PoolConfig address is independently read back and all fields match the reviewed specification.

## 5. Shared intended economics (Mainnet targets)

These are design targets, not live or audited facts:

- **Pool creation fee:** 0.01 SOL, with the intended 90% partner / 10% Meteora protocol allocation.
- **Curve trading fee:** exponential schedule starting at 20.00% and decaying over 120 one-slot periods using reduction factor 247 (approximately 0.9945% at period 120).
- **Trading-fee split:** QuoteToken collection in WSOL. After Meteora's protocol share, the remaining amount is intended to split 50/50 between the creator and WELP partner. Under the documented 20% protocol share, this is 40% of gross curve fees to each party.
- **Graduated DAMM v2 pool fee:** intended 1.00% (100 bps). The current Stage 1 builder uses a different migrated-pool fee option; that Devnet harness value must not be copied blindly into the Mainnet tiers.
- **Graduated liquidity:** intended 100% permanently locked, split 50% to the creator and 50% to WELP partner. The actual DAMM v2 position/escrow accounts and lock conditions must be decoded after migration before any "locked" badge or lifetime fee claim is exposed.
- **Token authority:** intended immutable mint and metadata/update authority, verified from the actual mint and metadata accounts after creation.

The DBC trading-fee split and the DAMM v2 liquidity-position fee rights are separate mechanisms. The UI and reward accounting must not conflate them.

## 6. What the current Stage 1 Devnet test actually proves

The current Stage 1 harness is a temporary, fixed-supply protocol test profile. It uses:

- one billion tokens at six decimals;
- approximately 18 SOL initial FDV;
- approximately 128.5243 SOL graduation FDV;
- a 35 SOL DBC quote-reserve migration threshold;
- the current 20% / 120-slot exponential fee configuration;
- atomic first buy, follow-up buy, sell and creator/partner quote-fee claim verification;
- construction (but not submission) of a DAMM v2 migration transaction.

This is **not** the final Blitz profile and is **not** the Titan profile. In particular, its 35 SOL number is a quote-reserve threshold, not Blitz's intended 35 SOL graduation FDV.

The Stage 1 on-chain transaction lifecycle and repository build/tests completed in the 14 December 2026 Run #4, but the separate live API/candle verification step failed. Consequently, no successful public certification archive was published, and Stage 1 must not be described as fully certified yet.

The Devnet harness must remain separate from the future Mainnet tier builders. Do not mutate the existing Devnet test PoolConfig or its already-created pool to make them appear to be Blitz or Titan.

## 7. Mainnet release conditions

Mainnet stays disabled until all of the following are complete:

1. Stage 1 Devnet lifecycle **and** live API/candle verification pass, and the real proof record is visible under `/coins`.
2. Blitz's custom-supply model is proven with Meteora SDK and on-chain Devnet tests; Titan's one-billion fixed-supply curve is independently verified.
3. Both tier configurations are decoded from their actual Mainnet accounts and checked against the final reviewed fields. Any supply-specific profile must be represented honestly in launch selection and config discovery.
4. The migrated DAMM v2 100-bps fee setting and 50/50 locked-position allocation are proven from the resulting state, not just config targets.
5. Wallet transaction messages are built, simulated against the selected cluster, and signed only by the user's connected wallet. Creator and partner fee claims each have tested transaction receipts.
6. Independent security/dependency reviews pass, production deployment checks pass, and the operator explicitly approves Mainnet activation.

Until then: keep `ACTIVE_CLUSTER = 'devnet'`, keep Mainnet config values empty, do not deploy a custom Mainnet Rust program, and do not enable public launch, buy, sell, claim or migration signing.

## 8. UI and data requirements

Every live coin record must carry its verified config/tier identity, actual token supply, decimals, spot price, FDV, live quote reserve, migration quote threshold and progress. The coin card, token war room and charts must use on-chain values for the connected network.

Creators select Blitz or Titan at launch. Blitz additionally requests a valid positive token supply. The form must display a quote preview derived from the exact SDK curve and show a clear unsupported/unavailable state if the required config is not deployed. New launches appear in `/coins` only after the on-chain pool is discovered; selecting a coin opens `/token/[mint]`.

The public Devnet proof archive remains visible after Mainnet activation and is always labelled Devnet/Test Only. Mainnet coins and Devnet test coins must never be mixed into one ambiguous network feed.
