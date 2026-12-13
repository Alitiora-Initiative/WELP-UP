# Release gates

**Updated:** 13 December 2026. A preview, code branch or local transaction build is not evidence that a protocol feature is live.

## Every change

- npm clean install, zero-warning ESLint, strict TypeScript, relevant tests and production build.
- Production dependency audit without unresolved blocking vulnerabilities.
- Rust format/Clippy/unit/host integration checks for on-chain changes.
- Secret scan; no secrets in source, client bundles or logs.
- Responsive preview checks and current README/docs/limits in the same PR.

## Market scoring

- `welp-market-quality-v2` reports a 0–100 weighted heuristic and returns its model ID, score range and 80-point entry floor from the market API.
- Regression tests cover Watch versus Blocked, missing-data warnings and the rule that missing trade counts receive no positive buy-pressure points.
- UI and docs must not describe scores as probabilities of profit or guaranteed safety.

## Manual Jupiter swaps

- Verified Webacy allow result and configured server-owned Jupiter referral account/fee.
- Exact positive raw amount within u64; wallet has funds plus 0.003 SOL reserve.
- Fresh Jupiter order and minimum output/fee details are visible.
- Current connected wallet matches taker and transaction version is supported.
- Slippage and 2.5% price-impact checks pass.
- User signs; provider result and Solana signature are reconciled.

## Meteora DBC

Production main remains read-only. Before enabling create-pool, first-buy, swap, claims or DAMM v2 migration:
1. Resolve SDK dependency security findings; no audit bypass.
2. Independently inspect the actual partner PoolConfig and fee/curve/migration/lock parameters.
3. Build signer material in the browser only.
4. Simulate the exact message with fresh blockhash and wallet/payer checks.
5. Complete Devnet create, buy, sell, fee claims, threshold and migration lifecycle.
6. Verify mint, pool, position NFT and locked liquidity from chain state.
7. Complete independent security review and explicit operator approval.

## Vault and treasury

Verify deployed program IDs, binary/source hash, upgrade authority, instruction/account invariants, independent audit, recovery and settlement before deposits or fee claims.

## Production promotion

Merge only green, reviewed changes. Verify the exact main SHA in the Vercel production deployment and confirm the welpup.fun alias resolves to that READY deployment. Record rollback target and remaining disabled surfaces.
