# WELP UP current controls and launchpad limits

This document describes the branch implementation, not a guarantee that the requested protocol profile is initialized or that a transaction can execute.

## DBC configuration

- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` are public constants in `src/config/launchpad.ts` and remain empty until initialized. `PARTNER_FEE_CLAIMER` is set to the supplied public Trust Wallet address.
- No DBC pool is listed unless a valid PoolConfig account is fetched from Helius and its owner, discriminator, layout and supported profile fields pass checks.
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

The `/rewards` Mainnet admin card is enabled solely for creating the reusable DBC PoolConfig. It requires the connected fee-claimer wallet, simulates the exact transaction, and verifies the created account before exposing the public address. It does not create a token mint or pool.

- DBC token pool creation / mint transaction.
- Atomic initial buy.
- DBC buy/sell swap.
- Creator and partner DBC fee claims.
- Manual DAMM v2 migration.
- Quick sell from portfolio.
- Any 100% LP-locked claim after migration.

These controls stay disabled until the production dependency audit and Snyk review are both green, the full Devnet lifecycle (create, buy, sell, claims, migration, position-lock verification) passes, and the resulting account state is independently reviewed. The upstream `bigint-buffer@1.1.5` issue is currently handled by the private pure-JavaScript compatibility package at `vendor/bigint-buffer`; CI's npm audit passes for that local dependency graph, but this is not an upstream patch or independent security audit. The separate Snyk required status still reports one failed check. No server-side private key is accepted.

## Current Devnet E2E funding limitation

- The GitHub Actions Devnet runner has no starter balance. Its direct RPC `requestAirdrop` returned HTTP 500 and the optional bootstrap endpoint returned HTTP 429.
- The upstream `devnet-pow` CLI requires at least 5,000 lamports in its payer before it can send a proof-of-work claim transaction. CI now fails early when the ephemeral payer is below that threshold instead of scanning faucet accounts pointlessly.
- No Devnet PoolConfig, mint, buy, sell or fee-claim transaction was submitted. The E2E is not marked successful and the launch/trading controls remain disabled.
- The Vercel feature preview is available on Devnet, but `DEVNET_DBC_CONFIG` is empty; a ready web deployment is not evidence of a configured on-chain pool.

## Production versus feature preview

- The Stage 1 implementation is on `feat/stage1-complete`, not the current production deployment.
- The production domain `welpup.fun` still serves Vercel's `main` deployment from commit `cab1681599f63fd77b982a30d077940d8d6f00aa`. Its root page shows the existing MAINNET application; `/rewards` and `/api/pools` return HTTP 404 there.
- The Stage 1 feature preview is a separate Devnet deployment. Its `/rewards` route returns HTTP 200, while `/api/pools` returns `state: not_configured` and an empty pool list because `DEVNET_DBC_CONFIG` is intentionally blank. This is the expected fail-closed state, not live DBC pool discovery.
- Do not describe the feature preview as production or infer on-chain readiness from a READY Vercel deployment.

## Security display rules

- A DBC `migrated` flag proves migration state only. It does not prove DAMM v2 LP position ownership, lock duration or permanent lock.
- Mint/freeze authority status is unknown when mint account data is unavailable; unknown is not the same as revoked.
- A 50/50 creator/partner split refers to the non-protocol fee share. Meteora's 20% protocol share means 50/50 of the remaining 80% is 40% of gross trading fees each.
