# WELP UP launchpad roadmap

**Updated:** 14 December 2026  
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
- [x] Read-only operator config validation, fee scan and migration threshold preflight scripts.
- [x] Regression tests for the DBC decoders, integer economics, metadata upload contract and transaction safety boundaries.

## Stage 1 — Devnet certification status

The isolated manual workflow and persistent Devnet test signer are implemented. The first on-chain attempt successfully submitted the Meteora PoolConfig creation transaction, then stopped because the verifier incorrectly treated the always-present `DynamicFeeConfig` struct as evidence that volatility fees were enabled. The on-chain disabled state is the struct's `initialized = 0` byte.

PR #79 corrects that verifier, adds regression coverage, synchronizes the npm lockfile, and adds recovery-first behavior: on rerun, the workflow checks an explicitly configured PoolConfig first, then searches the persistent signer's recent confirmed transactions for the interrupted run's Meteora PoolConfig and verifies it before considering a new creation transaction. It fails closed if a candidate exists but cannot be verified.

The Stage 1 workflow tests Devnet config verification/recovery, pool creation with a 0.005 SOL atomic first buy, a 0.005 SOL follow-up buy, a 10% token sell, partner and creator quote-fee claims, live pool detail/candle APIs, spot price, FDV and quote-reserve progress, and DAMM v2 migration-builder construction. It does **not** submit migration or test the final DAMM v2 escrow lock. It requires at least 0.05 Devnet SOL and uses the existing `DEVNET_TEST_KEYPAIR` GitHub Actions secret; no additional secret is required.

**Status:** not yet certified. Static tests, production build and a later Vercel preview have passed for the code correction, but a complete successful on-chain Stage 1 run is still required. Remote branches are preserved by the workflow.

## Phase 1 — runtime readiness

1. Configure the existing Helius and Pinata credentials in the Vercel project (no new secret names).
2. Initialize a partner-owned PoolConfig using a partner-authorized signing flow outside this no-private-key CLI. Set only its public address in `src/config/launchpad.ts`.
3. Independently verify every required PoolConfig field: SPL token type, six decimals, fixed-supply setting, mint/metadata authority policy, zero transfer-fee configuration, quote mint, migration option and threshold, 18/128.5243 SOL Q64.64 start/migration FDV, non-empty monotonic curve, creation fee and its program-enforced 90/10 destination split, exponential fee scheduler and activation point, quote collection mode, creator/partner fee split, LP vesting configuration and both permanent-lock allocations.
4. Confirm mainnet and preview cluster configuration are not mixed. The public config must point at the same network as the server RPC.
5. Validate pool pagination/rate usage and compare sampled reads against an independent Solana explorer/provider.

**Acceptance:** real config is decoded from the expected Meteora program; all profile fields match the approved spec; error and unconfigured modes remain explicit; no mock or synthetic pool data appears.

## Phase 2 — SDK transaction bridge

1. Re-evaluate the current official Meteora DBC SDK and its complete transitive production dependency graph. Do not merge the previous failed dependency tree or suppress vulnerability checks.
2. Integrate an audited, pinned SDK adapter with the current Solana Kit Wallet Standard connection without exporting keys.
3. Implement in browser memory only: mint signer generation, create-pool builder, optional atomic first-buy, DBC swap quotes, DBC swap, creator and partner fee claims, and DAMM v2 migration.
4. Simulate the exact serialized message on the intended Devnet before wallet signing; bind payer, wallet, program IDs, accounts, recent blockhash, token decimals, quote mint, slippage and minimum output.
5. Complete Stage 1 on Devnet: config verification/recovery, create with first-buy, follow-up buy, sell, creator/partner claims and live API verification. Stage 1 only constructs a DAMM v2 migration transaction; it does not submit it.
6. In a separate approved Devnet phase, test actual DAMM v2 migration and validate the resulting pool, position NFT, creator/partner LP allocation and lock/escrow behavior.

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
