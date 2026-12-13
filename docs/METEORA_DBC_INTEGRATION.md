# Meteora Dynamic Bonding Curve integration

**Current branch status:** direct Helius/public-RPC read paths, token telemetry, metadata pinning, a shared Meteora DBC config builder and local transaction-builder modules. The `/rewards` partner admin card can initialize a Mainnet DBC PoolConfig after exact transaction simulation and a `PARTNER_FEE_CLAIMER` wallet signature. Token pool creation, swaps, creator/partner fee claims and DAMM v2 migration remain disabled pending a clean dependency audit and verified Devnet lifecycle.

## Public configuration

The public launchpad configuration is in `src/config/launchpad.ts`:

- `ACTIVE_CLUSTER`: defaults to `devnet`; `NEXT_PUBLIC_SOLANA_CLUSTER` can select `devnet` or `mainnet-beta`.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG`: cluster-specific PoolConfig addresses.
- `PARTNER_FEE_CLAIMER`: expected partner fee claimer public key.
- `DBC_CONFIG_ADDRESS`: backwards-compatible alias for the active cluster's PoolConfig address.
- `LAUNCHPAD_TARGETS`: requested launch profile and economics, not proof of a deployed config.

`DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` remain empty until their corresponding PoolConfig accounts are initialized and verified. `PARTNER_FEE_CLAIMER` is set to the supplied public Trust Wallet address. A blank cluster config returns an empty discovery state. No DBC pool is fabricated to make the UI look populated.

## Existing runtime credentials

The runtime uses the existing secret names only:

- `HELIUS_RPC_URL`: server-only HTTPS JSON-RPC endpoint.
- `HELIUS_API_KEY`: server-only key, used when the URL is an API-keyless Helius host.
- `PINATA_JWT`: server-only token for public image/metadata pinning.

No new secret name, database or server-side signing key is introduced. Devnet RPC uses the existing `HELIUS_API_KEY` when available and otherwise falls back to the public Solana Devnet RPC endpoint. Mainnet RPC uses the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`; no additional RPC URL variable is read. The Vercel project environment inventory checked on 13 December 2026 did not contain `HELIUS_RPC_URL`, `HELIUS_API_KEY` or `PINATA_JWT`. Ordinary Devnet account reads can still use the public fallback, but Helius DAS metadata and Pinata uploads require those existing credentials.

## Implemented read paths

- `GET /api/pools`: fetches DBC VirtualPool accounts by program ID, config memcmp and published account size. Decodes reserves, Q64.64 spot price, mint supply, FDV, migration progress and fee accumulators. Edge cache: `s-maxage=5, stale-while-revalidate=10`.
- `GET /api/pools/[mint]`: retrieves one pool, recent signatures, parsed transactions, vault token-balance deltas, mint/freeze authority state, largest token accounts and accrued fee fields.
- `GET /api/pools/[mint]/candles?interval=1m|5m|15m|1h`: derives OHLCV bars only from successful parsed swaps and vault token-balance deltas. The token room uses TradingView Lightweight Charts and polls candles every 5 seconds; no sample candles are generated.
- `POST /api/upload-metadata`: validates image metadata, creates a five-minute Pinata signed URL restricted to the image's declared byte count and MIME type, and pins the Metaplex JSON after the browser uploads the image directly to Pinata. A small multipart compatibility path is retained.
- SOL/USD reference prices are taken from public DEX Screener WSOL pairs (handling WSOL as either base or quote); token names, symbols and images use Helius DAS `getAssetBatch` for the actual pool mints.
- `GET /api/portfolio/[owner]`: reads wallet SOL and SPL/Token-2022 accounts, filtered against DBC pools under the configured PoolConfig.
- `GET /api/meteora-dbc/status` and `/api/meteora-dbc/pools`: compatibility routes now delegate to the canonical launchpad config/read APIs.

## Requested target profile — not fully verified

The target values are one billion fixed-supply SPL tokens at six decimals, WSOL quote token, 35 SOL migration quote-reserve threshold, 0.01 SOL pool creation fee with intended 90/10 partner/Meteora split, exponential anti-sniper fee starting at 20% and decaying to approximately 1.0068% over 120 one-slot periods (Meteora SDK-derived reduction factor 246; the fee floors to 1.00% in basis points), quote-token fee collection, 50/50 creator/partner split of the non-protocol share, and intended 50/50 permanent-lock allocation.

Meteora takes its protocol fee share before creator/partner division. Thus the intended 50/50 creator/partner allocation of the remaining 80% is 40% of gross trading fees each. Actual account layout and on-chain values always take precedence over this target description.

The current PoolConfig decoder checks Meteora program ownership, discriminator and the published 1,048-byte layout. It validates WSOL quote mint, DAMM v2 migration, zero migration-fee percentages and base-token graduation threshold, the approximate 18 SOL initial and 128.5243 SOL graduation FDV (the latter is derived to hit the exact 35 SOL quote threshold) derived from the configured Q64.64 start/migration prices, a non-empty ascending liquidity curve, no additional liquidity vesting, quote-token fee collection, slot activation, standard SPL token type, six decimals, fixed one-billion-token supply before and after migration, a non-default leftover receiver, immutable token authority, 50/50 creator trading-fee split, 50/50 permanently locked LP percentages with no unlocked LP share, 0.01 SOL pool-creation fee, and the 20% exponential fee schedule over 120 one-slot periods with reduction factor 246. Meteora enforces the pool-creation fee split (90% partner / 10% protocol). Passing these read-profile checks still does not prove the resulting DAMM v2 position/escrow state or enable transaction signing.

## On-chain history and migration

Trade tape and candles are derived from parsed transactions by comparing the DBC base/quote vault token balances before and after a successful transaction. If no valid trades are found, the UI reports “Awaiting First Trade”. Total mint supply is shown as FDV; it must not be described as circulating market cap.

The DBC migrated flag is not proof of 100% permanent locking. DAMM v2 position/escrow accounts and lock parameters must be read and verified separately before displaying any locked-liquidity badge.

## Transaction release gate

These token/pool transactions remain disabled:

- Token pool creation and mint signer submission.
- Atomic first-buy.
- DBC buy/sell swaps.
- Creator/partner fee claims.
- Manual DAMM v2 migration.
- Portfolio quick-sell.

The `/rewards` Mainnet admin card is a deliberately scoped exception: it creates only the reusable PoolConfig using `createConfig2`, simulates the exact legacy transaction, and asks the connected partner wallet to sign. It verifies the resulting on-chain fee claimer, quote mint, DAMM v2 migration, 35 SOL threshold, fee schedule and LP split, then stores the public address locally for copy/paste into `MAINNET_DBC_CONFIG`. It does not make the config active in the server read APIs until that public constant is updated and deployed. The token/pool transaction paths remain locked.

The Meteora/Solana dependency graph previously inherited upstream `bigint-buffer@1.1.5` through `@solana/buffer-layout-utils` and SPL Token. GitHub's advisory identifies a high-severity buffer overflow in `toBigIntLE()` and lists no patched upstream npm release ([GHSA-3gc7-fjrx-p6mg](https://github.com/advisories/GHSA-3gc7-fjrx-p6mg)). WELP pins `bigint-buffer` to the private local `file:vendor/bigint-buffer` compatibility implementation (local package version `1.1.6`): pure JavaScript, no native addon, the same four functions consumed by the SDKs, and regression tests for byte order, zero padding, invalid inputs and large 33/257-byte buffers. This is a maintained compatibility fork, not an upstream patched release or an independent security audit.

GitHub Actions run `49149196514` tested code commit `266f762094260f150f25cc78504e3771906f4bf0`. Its Node job passed all 34 steps, including lint, TypeScript, regression tests, the Next.js production build, responsive Playwright tests and both npm audit gates; both audits reported zero vulnerabilities. Secret scanning and lockfile synchronization also passed. The Rust job had passed 14 of 15 substantive steps at the latest inspection, with host-only Solana integration-test compilation still running; an earlier run on the branch completed all 19 Rust steps. The required Snyk status still reports one failed test and must not be bypassed.

The Stage 1 feature preview from code commit `266f762094260f150f25cc78504e3771906f4bf0` reached READY at [welp-n3vdte8w0-jolse.vercel.app](https://welp-n3vdte8w0-jolse.vercel.app). Its `/rewards` route returned HTTP 200 and the DEVNET indicator; `/api/pools` returned `state: not_configured` with no pools because `DEVNET_DBC_CONFIG` is intentionally blank. The production domain remains on the older `main` commit `cab1681599f63fd77b982a30d077940d8d6f00aa`; production `/rewards` and `/api/pools` return HTTP 404, so Stage 1 has not been promoted. The later docs-only branch head `f80969211335809d76254b7b88fc1ff13a828aff` did not receive a new preview because Vercel's Hobby deployment quota was exhausted.

The Devnet lifecycle has not executed a WELP transaction. Public RPC `requestAirdrop` returned HTTP 500, and the optional bootstrap endpoint returned HTTP 429. The upstream `devnet-pow` claim flow requires at least 5,000 lamports in the payer before it can submit a proof-of-work claim; the ephemeral CI payer remained at 0. The revised E2E exits immediately with this precise reason before faucet scanning or any claim. No Devnet PoolConfig, test coin, buy, sell or claim signature has been produced. No Mainnet transaction has been submitted.

## Operator scripts

- `npm run launchpad:init`: builds and simulates a new `createConfig2` transaction by default. Add `--submit` to send from a local Solana CLI keypair; Mainnet requires an interactive confirmation. It never reads a private key from WELP/Vercel.
- `npm run launchpad:claim-scan`: prints on-chain partner/creator/protocol accrued fee totals. `npm run launchpad:claim -- --submit` can submit partner claims signed by the configured fee claimer using a local keypair.
- `npm run launchpad:migrate-check -- <base-mint>`: reads quote reserve and threshold. `npm run launchpad:migrate -- --mint <base-mint> --submit` builds, simulates and submits manual DAMM v2 migration using a local payer keypair.

PoolConfig creation and future fee claims require the partner's authorized signing environment, which is intentionally not implemented as a server-side secret.
