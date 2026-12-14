# WELP UP Transaction Release Gates

## Current status

The public application is pinned to Devnet for Stage 1 and remains read-only for on-chain transactions. The public UI must not present pool creation, first buy, buy, sell, creator/partner claim or DAMM v2 migration as available.

## Gate 1 — protocol and configuration

- Confirm the active cluster and expected Meteora DBC program ID.
- Independently inspect the active PoolConfig owner, discriminator, layout, quote mint, migration threshold and fee schedule.
- Keep Devnet and Mainnet PoolConfig addresses separate.
- Confirm the correct fee claimer from the decoded on-chain configuration.
- Do not treat source constants or target settings as proof of live on-chain state.

## Gate 2 — dependency and transaction review

- Audit the pinned Meteora SDK dependencies for production vulnerabilities.
- Verify the Solana Kit Wallet Standard signing bridge.
- Decode all transaction instructions and verify payer, program IDs, accounts, mints, amounts, fees, slippage and minimum output.
- Simulate the exact message on the intended cluster and fail closed on any error or ambiguous result.
- Require an explicit user wallet approval for every transaction.

## Gate 3 — Devnet lifecycle evidence

Certify each capability independently:
- create DBC pool;
- atomic first buy, if supported by the intended flow;
- buy;
- sell;
- creator fee claim;
- partner fee claim.

For every test, reconcile the confirmed signature and reread the expected on-chain accounts. Do not retry an uncertain transaction until its signature and resulting state are reconciled.

## Gate 4 — graduation and lock verification

- Verify DBC migration state.
- Decode the resulting DAMM v2 pool/position/escrow accounts.
- Verify ownership and allocation of the resulting liquidity positions.
- Only describe LP as locked when the actual position/escrow and lock conditions are independently proven.

## Gate 5 — Mainnet launch-tier profiles

Mainnet remains disabled and both tier configurations remain undeployed. The intended targets are defined in [LAUNCH_TIERS.md](LAUNCH_TIERS.md):

- **Blitz:** 35 SOL graduation FDV with a creator-selected positive token supply up to 1,000,000,000. Prove a supported variable-supply or supply-specific curve/configuration strategy with SDK quotes and funded Devnet tests. Reject zero and values above the cap.
- **Titan:** 85 SOL graduation FDV with a fixed 1,000,000,000-token supply. Independently calculate the start/migration prices, curve points and quote-reserve threshold.
- Keep token supply, FDV, live quote reserve and `migration_quote_threshold` as separate values in config, API and UI. A 35 SOL Devnet quote-reserve threshold is not a 35 SOL FDV.
- Verify the intended 100 bps migrated DAMM v2 fee and 50/50 creator/partner permanent-liquidity allocation from actual migrated position/escrow accounts; do not infer these from targets.
- Use separate Mainnet PoolConfig accounts and only show a tier as available after that tier's config is decoded and independently verified.

## Gate 6 — production release

- Repeat the complete verification against the intended Mainnet PoolConfig.
- Verify Mainnet RPC, wallet cluster selection and explorer links.
- Publish reviewed release evidence and updated user-facing disclosures.
- Enable only the capabilities whose individual gates have passed.

A DBC read path, a successful build, a metadata URI or a migration flag is not a transaction release approval.
