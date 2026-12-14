# WELP UP — Launchpad Roadmap

WELP UP is focused on the Meteora Dynamic Bonding Curve launchpad. This roadmap describes the current codebase and the remaining work for the same product.

## Delivered: launchpad read model

- [x] Pin the application to an explicit Solana cluster and keep Devnet/Mainnet PoolConfig values separate.
- [x] Connect through Solana Kit and Wallet Standard using the active cluster.
- [x] Read and validate the configured Meteora DBC PoolConfig.
- [x] Discover real DBC VirtualPool accounts across verified Blitz/Titan configs and matching creator-owned WELP configs.
- [x] Decode reserves, Q64.64 spot price, fee accumulators and migration state.
- [x] Build token detail history from parsed transactions and pool-vault balance deltas.
- [x] Display empty trade history honestly when no parsed swap exists.
- [x] Prepare creator token metadata and publish image/JSON to IPFS through Pinata.
- [x] Build the Devnet-only browser wallet path for per-selection PoolConfig creation, DBC pool creation, buys/sells and eligible DBC fee claims.
- [x] Read creator, partner and protocol fee telemetry.
- [x] Read connected-wallet SOL and DBC token holdings.
- [x] Show service configuration and release status.

## Current release boundary

Browser transaction controls are restricted to Devnet and are never enabled on Mainnet. Mainnet PoolConfig creation, token launches, trades and fee claims remain gated until both tier lifecycles and production reviews pass. DAMM v2 migration is not submitted.

## Verified on Devnet — operator-only evidence

- [x] Verify Blitz and Titan one-billion-token / six-decimal PoolConfigs field-by-field against the Meteora SDK.
- [x] Complete the Blitz funded test lifecycle: atomic first buy, follow-up buy, sell, partner/creator fee claims, live pool/detail/candles APIs and migration transaction construction without submission.
- [x] Preserve the Devnet certification record and keep its assets labelled as test-only.
- [ ] Run the Titan-only funded Devnet lifecycle: create/recover Titan pool, buy, sell, creator/partner claims, both-tier APIs and candles. Reuse prior Blitz evidence; do not repeat Blitz transactions.
- [ ] Verify other creator-selected Blitz supply and supported-decimal combinations with matching immutable PoolConfigs.
- [ ] Exercise DAMM v2 migration on Devnet and inspect actual position/escrow lock state.

The previous Blitz certification remains the passed historical record. Titan certification is still pending; this work does not enable Mainnet wallet signing.

## Next: transaction bridge certification

1. Complete the production dependency/security review for the pinned Meteora SDK versions.
2. Build each transaction with the deployed Meteora DBC program and the correct cluster-specific PoolConfig.
3. Decode the exact transaction instructions, payer, mints, amounts, fees, slippage and minimum output before wallet approval.
4. Simulate the exact message against Devnet and reject any failed or ambiguous result.
5. Verify the user's explicit wallet signature and reconcile the resulting signature/account state.
6. Certify create-pool, first-buy, buy, sell and fee-claim paths independently. Do not infer one capability from another.
7. Verify DAMM v2 position/escrow ownership and lock allocations from on-chain accounts after graduation.

## Later: production readiness

- Review the Mainnet PoolConfig and fee-claimer addresses independently.
- Repeat transaction simulations and lifecycle tests against the exact Mainnet configuration.
- Validate mobile wallet handoff, transaction review and recovery from interrupted signing.
- Confirm RPC rate limits, provider failures, stale data handling and service alerts.
- Publish release evidence and update all user-facing limits before enabling any action.

