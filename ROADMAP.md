# WELP UP launchpad roadmap

**Updated:** 13 December 2026  
**Product direction:** one non-custodial Solana launchpad and trading terminal built around Meteora DBC reads, creator metadata preparation and on-chain wallet visibility.

This roadmap separates implemented read paths from future transaction capabilities. A target PoolConfig, disabled button, local transaction builder or test fixture is not proof of a live launch or trade.

## Delivered in this branch

- [x] Public DBC config constants in `src/config/launchpad.ts`; empty by default.
- [x] Helius-only server JSON-RPC helper using the existing `HELIUS_RPC_URL` / `HELIUS_API_KEY` secret names.
- [x] PoolConfig account owner/discriminator/layout validation and fail-closed profile checks.
- [x] Helius DBC VirtualPool discovery filtered by config address, with direct reserve reads and short edge caching.
- [x] Mint supply reads and integer-based Q64.64 spot price / FDV calculations.
- [x] Single-token DBC telemetry: vault addresses, spot price, migration progress, accrued quote fees, real parsed swap history, candles and largest token accounts.
- [x] Metadata image validation and image+JSON IPFS pinning with the existing `PINATA_JWT`.
- [x] Discovery terminal, create-coin metadata studio, token war room, fee telemetry dashboard and wallet holdings view.
- [x] Simulate-first config initializer, partner fee-claim and DAMM v2 migration CLI scripts (explicit `--submit` required for writes).
- [x] Partner-only Mainnet PoolConfig initializer card on `/rewards`: `createConfig2`, live rent/fee estimate, exact transaction simulation, Trust Wallet/Wallet Standard signature, on-chain verification and one-tap address copy.
- [x] Regression tests for the DBC decoders, integer economics, metadata upload contract and transaction safety boundaries.

## Phase 1 — runtime readiness

1. Configure the existing Helius and Pinata credentials in the Vercel project (no new secret names).
2. Copy the Mainnet address from the verified Rewards admin card into `MAINNET_DBC_CONFIG`, then redeploy.
3. Complete the real Devnet config/pool/first-buy/buy/sell/partner-claim/API lifecycle once a permitted Devnet funding source is available. Current CI uses Helius's paginated `getProgramAccountsV2` with the exact Anchor discriminator and difficulty-byte filters (10,000 accounts per page, 20 pages per tier), scans difficulties 3, 2 and 1, and rejects incomplete tiers. The latest run still hit the page cap for all three tiers; the bounded common-tier fallback found no funded source, while RPC airdrop/bootstrap returned HTTP 500/429. The ephemeral payer remained at zero and no WELP transaction was sent. This does not prove all public faucets are empty; a funded faucet has not yet been verified within the bounded search.
4. Independently verify every required PoolConfig field: SPL token type, six decimals, fixed-supply setting, mint/metadata authority policy, zero transfer-fee configuration, quote mint, migration option and threshold, 18/128.5243 SOL Q64.64 start/migration FDV, non-empty monotonic curve, creation fee and its program-enforced 90/10 destination split, exponential fee scheduler and activation point, quote collection mode, creator/partner fee split, LP vesting configuration and both permanent-lock allocations.
5. Confirm mainnet and preview cluster configuration are not mixed. The public config must point at the same network as the server RPC.
6. Validate pool pagination/rate usage and compare sampled reads against an independent Solana explorer/provider.

**Acceptance:** real config is decoded from the expected Meteora program; all profile fields match the approved spec; error and unconfigured modes remain explicit; no mock or synthetic pool data appears.

## Phase 2 — SDK transaction bridge

1. [x] Re-evaluate the Meteora DBC SDK and its complete transitive production dependency graph. The inherited upstream `bigint-buffer@1.1.5` advisory has no patched upstream release, so this branch replaces it with the repository-local pure-JavaScript compatibility package at `vendor/bigint-buffer`; the full CI Node job and npm audit pass on commit `280830507a0f651fb87629c893bc6b04626578f2`. Keep the local fork under regression tests and maintenance review; the separate Snyk required status must still pass before transaction enablement.
2. Integrate an audited, pinned SDK adapter with the current Solana Kit Wallet Standard connection without exporting keys.
3. Implement in browser memory only: mint signer generation, create-pool builder, optional atomic first-buy, DBC swap quotes, DBC swap, creator and partner fee claims, and DAMM v2 migration.
4. Simulate the exact serialized message on the intended Devnet before wallet signing; bind payer, wallet, program IDs, accounts, recent blockhash, token decimals, quote mint, slippage and minimum output.
5. Run the full Devnet lifecycle: create, first-buy, buy, sell, creator claim, partner claim, threshold transition and migration.
6. Validate the resulting mint, curve pool, DAMM v2 pool, position NFT, creator/partner LP allocation and lock/escrow behavior.

**Acceptance:** complete test evidence, no unresolved blocking dependency/security issue, deterministic account verification and a reviewed rollback/recovery procedure. Only then may explicitly scoped transaction controls be proposed for release.

## Phase 3 — production transaction rollout

- Enable only the transaction paths that passed their own gate.
- Keep quote/reserve/price display based on chain data and confirmed slot/signature state.
- Reconcile every submitted transaction against signature status and affected accounts.
- Keep failed, pending and expired transactions visibly distinct.
- Never auto-claim or auto-migrate without explicit product authorization, reviewed program semantics and user/partner consent.

## Phase 4 — verified DAMM v2 custody and rewards state

- Read the actual DAMM v2 pool and its position/escrow accounts after migration.
- Verify creator and partner lock allocation, NFT/position owner, lock duration and unlock/withdrawal constraints.
- Only display a “100% permanently locked” claim after the actual on-chain position/escrow state proves it.
- Reconcile accrued DBC quote fees with successful claim signatures and recipient balance changes.

## Explicit non-goals for this release

- A custom WELP bonding curve or Raydium LaunchLab rail.
- A server-side private key, custodial hot wallet or unattended signing daemon.
- Fake pool cards, fabricated trades, placeholder candles, estimated fee balances or synthetic portfolio holdings.
- A new database, new environment secret names or an off-chain source of truth for reserves.
- Promises of listing, price appreciation, exit liquidity or risk-free trading.

Every material phase must update README, the relevant integration docs, tests and release gates in the same PR.
