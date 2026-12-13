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
- **Configuration:** `ACTIVE_CLUSTER` is pinned to `devnet` for Stage 1. `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` live in `src/config/launchpad.ts` and stay empty until their on-chain PoolConfig accounts are independently verified. `PARTNER_FEE_CLAIMER` retains the Mainnet Trust Wallet public address; the manual Devnet E2E workflow assigns the ephemeral test signer as the Devnet config's fee claimer without changing that Mainnet constant. `DBC_CONFIG_ADDRESS` is a compatibility alias for the active cluster's config. Devnet RPC uses the existing `HELIUS_API_KEY` or the official Solana Devnet RPC endpoint. Mainnet requires the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`. No additional secret or database is required.
- **Operator scripts:** `launchpad:init`, `launchpad:claim-scan` and `launchpad:migrate-check` are read-only verification/preflight commands. The separate `scripts/devnet-e2e.ts` runs only from the manual Devnet workflow and uses a fresh in-memory test signer; it never stores or prints private key material.

## Manual Devnet Stage 1 certification

Run [WELP Stage 1 Devnet E2E](https://github.com/Alitiora-Initiative/WELP-UP/actions/workflows/devnet-stage1-e2e.yml) from the `main` branch using **Run workflow**. After dependency installation, the job creates a fresh in-memory signer and prints only its public address in the E2E step log. Send at least **0.15 Devnet SOL** to that address within ten minutes; **0.5 Devnet SOL is the recommended test funding amount**. The workflow uses the existing `HELIUS_API_KEY` secret when available and the official Solana Devnet RPC fallback. It adds no new secret and does not use airdrop or faucet endpoints.

The operator-only test creates and verifies a Meteora DBC PoolConfig, launches a test SPL token with an atomic first buy, performs buy/sell swaps, checks live pool APIs and parsed trade candles, claims partner and creator quote fees, and builds (but does not submit) the DAMM v2 migration transaction while the test pool remains below its 35 SOL quote-reserve threshold. The workflow then runs ESLint, TypeScript, the Node test suite and the production build. On success it commits the verified Devnet PoolConfig address, leaves Mainnet configuration unchanged, deletes non-main branches and writes a certification report with Devnet Solscan links to the Actions summary. Private signer material is never written to disk, uploaded as an artifact or committed. This operator test does not enable browser wallet transaction signing or establish a permanent DAMM v2 LP lock.

## Launch profile — targets, not verified deployment facts

The public config file records the requested launch profile for review: standard SPL, one billion tokens, six decimals, DAMM v2 migration, a 35 SOL quote-reserve threshold, a 0.01 SOL creation fee with 90/10 partner/Meteora allocation, quote-token fee collection, exponential 20% fee decaying over 120 slot periods to approximately 0.9945% (nearest integer reduction factor 247), and intended creator/partner permanent-lock allocations of 50/50.

These values are **targets**. The current PoolConfig decoder verifies the owner, discriminator and published account layout, then checks WSOL quote mint, DAMM v2 migration, zero migration fee, no base-token migration threshold, the requested approximate 18/128.5243 SOL virtual market caps, no extra vesting, quote-token fee collection, slot activation, SPL Token, six decimals, one-billion fixed supply, non-default leftover receiver, immutable token/metadata authority, 50/50 creator/partner trading-fee split, 50/50 permanent-lock LP allocation, 0.01 SOL pool-creation fee, the 20% exponential scheduler over 120 one-slot periods with the 247 reduction factor, and the 35 SOL quote migration threshold. These account-level checks still do not prove a migrated DAMM v2 position is permanently locked; that requires reading the resulting position/escrow accounts. Do not display the target as a live or audited configuration.

Meteora applies a protocol share before the creator/partner split. With a 50/50 split of the remaining 80%, the period-120 fee of approximately 0.9945% gross yields about 0.1989% protocol and 0.3978% each to creator and partner of gross trade volume. Actual account state and the active PoolConfig govern; UI targets do not override them.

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


## Devnet Stage 1 certification

Stage 1 must be certified on Devnet before any Mainnet configuration is enabled. The public app remains read-only for transaction signing; the isolated manual workflow tests the live Meteora DBC lifecycle on Devnet only.

Before the first run, authenticate GitHub CLI for this repository and run `npm run launchpad:devnet-keypair:init` once. It creates the repository secret `DEVNET_TEST_KEYPAIR` without writing a local key file, refuses to overwrite an existing secret, and prints only the public funding address. The workflow reuses this same signer on reruns; never send Mainnet SOL to it.

Fund that Devnet address with at least **0.05 Devnet SOL (50,000,000 lamports)**. The workflow waits for that minimum, then performs PoolConfig creation, an atomic 0.005 SOL first buy, a 0.005 SOL `swap2` buy, a `swap2` sell, live `/api/pools` and `/api/pools/[mint]/candles` checks, and partner/creator fee claims. It writes the verified Devnet PoolConfig to `src/config/launchpad.ts` only on successful completion. `ACTIVE_CLUSTER` remains `devnet`; `MAINNET_DBC_CONFIG` remains empty. The DAMM v2 migration builder is checked but no migration is submitted.
