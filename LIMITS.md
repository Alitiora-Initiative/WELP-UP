# WELP UP current controls and launchpad limits

This document describes the branch implementation, not a guarantee that the requested protocol profile is initialized or that a transaction can execute.

## DBC configuration

- `DBC_CONFIG_ADDRESS` and the cluster-specific PoolConfig addresses are public constants in `src/config/launchpad.ts`. Devnet/Mainnet PoolConfig values remain empty until verified; `PARTNER_FEE_CLAIMER` retains the Mainnet Trust Wallet public address.
- No DBC pool is listed unless a valid PoolConfig account is fetched from Solana RPC and its Meteora program owner, discriminator, layout and supported profile fields pass checks.
- The operator-only Stage 1 workflow uses the persistent `DEVNET_TEST_KEYPAIR` Actions secret only on Devnet. This isolated workflow does not grant the public app/API a server-side signing key.
- Helius and Pinata runtime credentials use only the existing `HELIUS_RPC_URL`, `HELIUS_API_KEY` and `PINATA_JWT` names. If absent, services show an explicit configuration error.
- The profile in `LAUNCHPAD_TARGETS` is a requested target, not an assertion that a live PoolConfig matches it.

## Market and pool data

- Pool discovery reads Meteora DBC program accounts filtered by the configured PoolConfig.
- Base/quote reserves and accrued fee fields are decoded from PoolState account bytes.
- Spot price is calculated from Q64.64 square-root price using integer arithmetic.
- Supply is read from the mint account. The valuation derived from total minted supply is **FDV / total-supply value**, not circulating market cap.
- SOL/USD is derived from the deepest public DEX Screener WSOL/USD pool; pairs may have WSOL as the base or quote token. USD values stay unavailable if no valid liquid pair is returned. Token display metadata comes from Helius DAS for the actual DBC mint addresses. If missing, USD values show unavailable; SOL/raw values remain.
- Migration progress is quote reserve divided by the actual configured migration quote threshold. It is not a market-cap estimate.
- The PoolConfig read profile compares Q64.64 `sqrt_start_price` and `migration_sqrt_price` valuations with the approximately 18/128.5243 SOL FDV targets (±2%); a missing or mismatched price fails closed.
- Trade tape and candles are built from recent parsed transaction token-balance deltas for the pool vaults. No trade is invented. Empty history shows “Awaiting First Trade”.
- Largest token accounts come from Solana RPC; owner details remain unknown if RPC does not provide them.

## Metadata upload

- POST `/api/upload-metadata` accepts a PNG, JPEG, WEBP or GIF logo, maximum 5 MB, plus name, symbol, description and optional HTTPS links.
- The creator studio requests a short-lived Pinata signed upload URL from the server, restricted to that file's exact size and MIME type. The browser uploads image bytes directly to Pinata; the server then pins only the Metaplex-style JSON using the existing `PINATA_JWT`.
- A multipart compatibility path remains for smaller uploads, but the creator studio uses the direct signed URL path for the full 5 MB image limit.
- Pinning metadata does not create a mint, pool or token. The returned URI is a preparation artifact.
- The 5 MB Creator Studio path sends image bytes directly from the browser to the short-lived Pinata URL, avoiding the Vercel Function request-body cap. The multipart compatibility path remains subject to Vercel's request-body limit.

## Transactions intentionally disabled

- DBC pool creation / mint transaction.
- Atomic initial buy.
- DBC buy/sell swap.
- Creator and partner DBC fee claims.
- Manual DAMM v2 migration.
- Quick sell from portfolio.
- Any 100% LP-locked claim after migration.

These public controls stay disabled until the SDK dependency graph passes the production security review, the wallet-signing bridge and exact transaction simulation are independently reviewed, and the relevant Devnet release gates pass. The limited Stage 1 workflow tests config verification/recovery, pool create/first-buy, follow-up buy, sell, quote-fee claims and read APIs; it constructs but does not submit DAMM v2 migration. It does not prove the resulting position/escrow lock. Its GitHub Actions signer is restricted to the isolated Devnet workflow; public API routes do not accept signing keys.


## Stage 1 certification boundary

- The workflow requires at least 0.05 Devnet SOL and uses the existing persistent `DEVNET_TEST_KEYPAIR` secret. It does not require a new secret or use a faucet.
- It verifies an existing `DEVNET_DBC_CONFIG` when set. If blank, it checks the test signer's recent confirmed transactions for a matching Meteora PoolConfig and reuses it before creating another.
- Disabled dynamic fees are proved by `poolFees.dynamicFee.initialized === 0`; the inline dynamic-fee struct being non-null is expected and is not an enabled-state signal.
- The workflow keeps `ACTIVE_CLUSTER` at `devnet`, leaves `MAINNET_DBC_CONFIG` blank, does not alter the Mainnet partner-claimer constant and preserves remote Git branches.
- A passing Stage 1 run is not a Mainnet approval, does not enable browser signing and does not prove permanent DAMM v2 LP locking.

## Security display rules

- A DBC `migrated` flag proves migration state only. It does not prove DAMM v2 LP position ownership, lock duration or permanent lock.
- Mint/freeze authority status is unknown when mint account data is unavailable; unknown is not the same as revoked.
- A 50/50 creator/partner split refers to the non-protocol fee share. Meteora's 20% protocol share means 50/50 of the remaining 80% is 40% of gross trading fees each.
