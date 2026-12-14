# WELP UP — Solana Meme Launchpad & Trading Terminal

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e)](LICENSE) [![Solana](https://img.shields.io/badge/Solana-mainnet%20wallet--signed-111111)](https://solana.com)

**WELP UP is a non-custodial Solana meme-token launchpad interface built around Meteora Dynamic Bonding Curve (DBC) discovery and DAMM v2 graduation telemetry.** The current implementation combines live DBC pool discovery, a dedicated searchable `/coins` directory, creator metadata preparation, a token war room, real parsed trade history, accrued-fee visibility and wallet-owned token portfolio reads.

Production domain: [welpup.fun](https://welpup.fun) · Repository: [Alitiora-Initiative/WELP-UP](https://github.com/Alitiora-Initiative/WELP-UP)

> The application is designed so that a connected wallet controls signing. The repository does not receive a user's seed phrase or private key. Code, UI targets and a successful preview build are not proof that a PoolConfig is initialized, that a protocol transaction is executable, or that liquidity is permanently locked.

## Product surfaces

| Route | Current implementation |
|---|---|
| `/coins` | Searchable on-chain directory with live-curve, near-graduation and graduated filters, sort controls, and copyable mint addresses. Shares the same bounded `/api/pools` feed as the homepage. |
| `/` | Launchpad discovery terminal. Reads configured DBC pools from Solana RPC, separates new/near-graduation/migrated pools, displays real reserves, Q64.64 prices, total-supply FDV, quote-reserve progress and fee-state fields. King of the Hill currently means the most advanced active curve with an observed swap, not a predictive momentum ranking. |
| `/launch` | Creator studio for token identity, image validation and Metaplex-style metadata JSON. The server issues a short-lived, size/MIME-restricted Pinata signed URL for direct browser-to-IPFS image upload; the server pins the Metaplex JSON via the existing `PINATA_JWT`. It is a metadata-preparation flow; it does not yet create a DBC pool or perform an initial buy. |
| `/token/[mint]` | Token war room. Reads the DBC VirtualPool, quote/base vaults, on-chain accrued fees, recent signatures and parsed transactions, mint authorities and largest token accounts. Candles are built only from parsed swaps; a new pool shows “Awaiting First Trade”. |
| `/rewards` | Aggregates real creator, partner and protocol quote-fee fields decoded from the DBC PoolState. Claim controls are intentionally disabled pending SDK security and Devnet claim verification. |
| `/portfolio` | Reads the connected wallet's SOL balance and SPL Token / Token-2022 accounts, then filters them to mints found under the configured WELP DBC PoolConfig. Quick-sell is not enabled. |
| `/launch-studio` | Redirects to `/launch`. The old external PumpPortal/Pump.fun studio is no longer the primary launch interface. |

## Current architecture

- **Wallet:** existing Solana Kit + Wallet Standard connection remains the client signing boundary.
- **Chain reads:** server-side Helius JSON-RPC using only the existing `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` secret names. No database or indexer is required for this first read model.
- **Pool discovery:** `getProgramAccounts` filters Meteora's DBC program by the configured PoolConfig. `/coins` reuses this same chain-derived feed, applies name/ticker/mint search, and sorts newest-first by activation slot, by total-supply FDV, or by curve progress. The API currently caps the visible result set at 250 pools per refresh and reports when capped; it is not an unbounded history index. The decoder checks program ownership, published account discriminators, layout and config address before presenting a pool.
- **Pool detail:** `getSignaturesForAddress` and parsed `getTransaction` results are reconciled against base/quote vault token-balance deltas. Failed transactions, non-pool activity and missing balance deltas are not shown as trades.
- **Price:** spot price is decoded from the DBC Q64.64 square-root price using integer arithmetic. SOL/USD comes from a public DEX Screener WSOL pair selected by USD liquidity, whether WSOL is the base or quote token; if no valid pair is available, USD values remain unavailable. Token names, tickers and image URIs are fetched for the actual DBC mints through Helius DAS `getAssetBatch`. Total-supply valuation is labelled FDV, not circulating market cap.
- **Metadata:** `/api/upload-metadata` validates image headers and metadata fields, issues a short-lived size/MIME-restricted Pinata signed URL for direct browser-to-IPFS image upload, then pins the Metaplex JSON server-side through the existing `PINATA_JWT`.
- **Configuration:** `ACTIVE_CLUSTER` is pinned to `devnet` for Stage 1. `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` live in `src/config/launchpad.ts` and stay empty until their on-chain PoolConfig accounts are independently verified. `PARTNER_FEE_CLAIMER` retains the Mainnet Trust Wallet public address; the manual Devnet E2E workflow uses the persistent `DEVNET_TEST_KEYPAIR` signer as the Devnet config's fee claimer without changing that Mainnet constant. `DBC_CONFIG_ADDRESS` is a compatibility alias for the active cluster's config. Devnet RPC uses the existing `HELIUS_API_KEY` or the official Solana Devnet RPC endpoint. Mainnet requires the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`. No additional secret or database is required.
- **Operator scripts:** `launchpad:init`, `launchpad:claim-scan` and `launchpad:migrate-check` are read-only verification/preflight commands. The separate `scripts/devnet-e2e.ts` runs only from the manual Devnet workflow, loads the persistent signer from the `DEVNET_TEST_KEYPAIR` Actions secret, and never writes or prints private key material.

## Devnet Stage 1 certification

Stage 1 is a manually dispatched, **Devnet-only** protocol lifecycle test. The public site remains read-only for transaction signing. Mainnet configuration and user-facing transaction signing remain disabled.

Before the first run, authenticate GitHub CLI with repository secret-write access and run `npm run launchpad:devnet-keypair:init` once. The bootstrap creates a persistent Devnet-only signer and stores its JSON keypair only as the GitHub Actions repository secret `DEVNET_TEST_KEYPAIR`. It refuses to overwrite an existing secret, writes no local key file and prints only the public funding address. Never paste, print or commit the secret value. Never send Mainnet SOL to this address.

Fund the displayed Devnet public address with at least **0.05 Devnet SOL (50,000,000 lamports)**. The manual workflow waits up to ten minutes for this minimum. It uses the existing `HELIUS_API_KEY` secret when available and falls back to the official Solana Devnet RPC endpoint. It does not use an airdrop/faucet endpoint and requires no new secret.

The workflow first verifies the persistent signer and the on-chain PoolConfig. If `DEVNET_DBC_CONFIG` is already set, it loads and verifies that exact account. If the constant is blank, it scans the signer's recent confirmed transactions for a Meteora DBC PoolConfig created by an earlier interrupted run, checks the program owner, account discriminator, fee claimer, quote mint, migration mode, fee scheduler, disabled dynamic-fee state, creation fee and migration threshold, then reuses it. It creates a new PoolConfig only when no matching existing account is found. This avoids paying to create a duplicate config after an interrupted run and fails closed when an account cannot be decoded or does not match the reviewed profile.

Before creating a test pool, the runner also scans the signer's recent confirmed transactions for DBC VirtualPool accounts matching the verified config and signer as creator. Pool addresses are also derived from confirmed DBC transaction token-balance metadata when the RPC has not yet indexed the pool account. A single matching pool is reused only when its account decodes, it is not migrated and both token and SOL reserves are positive. If a confirmed transaction proves a pool PDA should exist but the account is not visible or does not decode, the run stops rather than creating a duplicate. For a newly confirmed atomic pool-and-first-buy transaction, the workflow logs the signature, expected pool address and mint before read-back, retries the account lookup, and reports the last RPC read result if verification still fails.

After both tier configs are verified, the operator-only lifecycle creates a Blitz test SPL token with an atomic **0.005 SOL** first buy, performs a **0.005 SOL** follow-up `swap2` buy, sells 10% of the available test-token balance, verifies partner and creator quote-fee claims, checks live `/api/pools`, `/api/pools/[mint]` and `/api/pools/[mint]/candles` data, and independently checks spot price, FDV and quote-reserve progress. It constructs a DAMM v2 migration transaction for validation but **does not submit migration**; the Blitz test pool must remain below the **30 SOL** quote-reserve threshold. Titan PoolConfig is independently created/recovered and verified on-chain; its full pool/trading/API lifecycle remains a separate release gate.

After every Stage 1 lifecycle, API, lint, TypeScript, test and production-build check passes, the workflow also writes `public/launchpad/devnet-certifications.json` and commits it with the verified Devnet config. The `/coins` directory reads this public record and shows the tested mint, DBC pool and individual Solscan Devnet transaction links for pool creation/first buy, follow-up buy, sell, and both fee claims. Each live pool card is labelled `DEVNET · TEST ONLY`; the proof archive remains visible if the active cluster is later changed to Mainnet. Failed or partial runs do not create a `STAGE 1 PASSED` record.

Only after all lifecycle, API, lint, TypeScript, test and production-build checks pass does the workflow commit the verified `DEVNET_DBC_CONFIG` address to `main`. `ACTIVE_CLUSTER` remains `devnet`, `MAINNET_DBC_CONFIG` remains blank, and the Mainnet `PARTNER_FEE_CLAIMER` constant is unchanged. Remote branches are preserved; the workflow does not automatically delete branches. The test signer private key stays in process memory and is zeroed before exit. This certification does not enable browser wallet signing or prove post-migration DAMM v2 position/escrow lock state.

## Stage 1 test profile and future Mainnet tiers



The original tier specification is preserved: **Blitz** uses 18 SOL initial FDV and 35 SOL migration FDV with creator-selected positive whole-token supply up to one billion; **Titan** uses 28 SOL initial FDV and 85 SOL migration FDV with fixed one-billion supply.



Meteora's `migration_quote_threshold` is a separate quote-reserve amount. The SDK `buildCurveWithMarketCap` derives **14.617236932 SOL** for Blitz and **30.995538807 SOL** for Titan. The migration-supply shares are approximately 41.7635% for Blitz and 36.4653% for Titan. These are calculated outputs, not values manually overwritten into the config.



Meteora DBC supports base-token decimals **6, 7, 8 or 9**; decimals 1–5 are rejected by the current program/SDK. SOL/WSOL quote decimals remain 9. Each unique Blitz supply/decimal choice requires a matching immutable PoolConfig. Creator Studio previews the tier/supply/decimal selection; per-launch config provisioning and public launch signing remain disabled.



The builder derives the 20% to 100 bps fee schedule with Meteora `getFeeSchedulerParams`, then verifies the terminal whole-bps result with `calculateFeeSchedulerEndingBaseFeeBps`. The on-chain verifier compares the decoded fee fields to a fresh SDK build; it does not assume a reduction factor from documentation.

Shared economics: 0.01 SOL pool-creation fee (10% protocol / 90% partner), 20% exponential DBC fee over 120 one-slot periods with the SDK-derived reduction factor 246 (approximately 1.0068% raw; floored to 100 bps by the SDK), QuoteToken fee collection, 50/50 split of remaining post-protocol DBC fees, FixedBps100 DAMM v2 migration fee option (1.00%), and intended 50/50 permanently locked partner/creator LP positions. The actual LP lock is not claimed until the DAMM v2 position/escrow state is decoded.



See [docs/LAUNCH_TIERS.md](docs/LAUNCH_TIERS.md) for SDK math, exact reserve thresholds and release gates. Mainnet remains disabled.

## Directory and responsive behaviour

The `/coins` screen is a client-side view over the same verified on-chain pool feed used by `/`. Search and filters never add local sample assets. “Newest” means the DBC activation slot (not a wall-clock creation timestamp); market-cap sorting uses total-supply FDV, not circulating market capitalization.

The shared app shell uses a global border-box model, root overflow containment, min-width resets on grid/flex children, responsive pool-card grids and horizontal containment for wide legacy tables. These CSS safeguards are in place, but a browser/device matrix visual test at 360px, 1024px, 1280px and 1366px remains part of release verification.

## What is deliberately not enabled

The user-facing UI does **not** enable DBC pool creation, atomic first-buy, DBC swaps/sells, creator or partner claim transactions, manual DAMM v2 migration, or post-migration LP lock claims. A separate manual GitHub Actions workflow performs a funded, ephemeral-signer Devnet certification of the protocol lifecycle; it does not enable browser signing or provide a production release gate by itself. Until that workflow completes successfully and the migration position/escrow state receives independent review, all user-facing signing actions remain disabled. There is no bypass switch.

A DBC state showing `migrated = true` does not prove that 100% of DAMM v2 liquidity is permanently locked. The app labels LP-lock status unverified until the resulting DAMM v2 position/escrow accounts are fetched and their locked allocations decoded.

## Existing deployment secrets

The launchpad runtime uses only the existing secret names `HELIUS_RPC_URL`, `HELIUS_API_KEY` and `PINATA_JWT`; it introduces no new secret name. The Vercel project environment inventory checked on **13 December 2026** did not contain these three names. Devnet public RPC can serve ordinary chain reads without Helius, but Helius DAS metadata and Pinata uploads require their respective existing credentials; Mainnet RPC also requires the existing Helius endpoint/key. Never paste secret values into source, public config, issues or chat.

Vercel's `VERCEL_TOKEN`, `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` are deployment/CI credentials, not browser/runtime configuration. They must remain in the GitHub/Vercel integration and must not be shipped to client code.

## Development

Requirements: Node.js 24 and npm.

```bash
npm ci
npm run lint
npm run typecheck
npm run test:meteora-dbc
npm run test:launchpad-economics
npm run test:launchpad-metadata
npm run test:launchpad-contract
npm run build
```

Read [docs/README.md](docs/README.md), [docs/METEORA_DBC_INTEGRATION.md](docs/METEORA_DBC_INTEGRATION.md) and [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) before modifying protocol paths.

Digital assets can lose all value. WELP UP is software, not an investment adviser, broker, custodian or guarantee of execution.
