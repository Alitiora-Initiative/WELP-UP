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
| `/rewards` | Shows live creator/partner/protocol fee telemetry and, for the connected `PARTNER_FEE_CLAIMER` wallet while `MAINNET_DBC_CONFIG` is empty, a mobile-ready Mainnet admin card to create and verify the partner PoolConfig. Creator/partner fee claims remain disabled. |
| `/portfolio` | Reads the connected wallet's SOL balance and SPL Token / Token-2022 accounts, then filters them to mints found under the configured WELP DBC PoolConfig. Quick-sell is not enabled. |
| `/launch-studio` | Redirects to `/launch`. The old external PumpPortal/Pump.fun studio is no longer the primary launch interface. |

## Current architecture

- **Wallet:** existing Solana Kit Wallet Standard auto-discovery remains the primary signing boundary; Trust Wallet’s injected Solana provider is also supported in its iOS/Android DApp browser for the Mainnet admin config flow. No WalletConnect project ID or extra wallet secret is used.
- **Chain reads:** server-side Helius JSON-RPC using only the existing `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` secret names. No database or indexer is required for this first read model.
- **Pool discovery:** `getProgramAccounts` filters Meteora's DBC program by the configured PoolConfig. `/coins` reuses this same chain-derived feed, applies name/ticker/mint search, and sorts newest-first by activation slot, by total-supply FDV, or by curve progress. The API currently caps the visible result set at 250 pools per refresh and reports when capped; it is not an unbounded history index. The decoder checks program ownership, published account discriminators, layout and config address before presenting a pool.
- **Pool detail:** `getSignaturesForAddress` and parsed `getTransaction` results are reconciled against base/quote vault token-balance deltas. Failed transactions, non-pool activity and missing balance deltas are not shown as trades.
- **Price:** spot price is decoded from the DBC Q64.64 square-root price using integer arithmetic. SOL/USD comes from a public DEX Screener WSOL pair selected by USD liquidity, whether WSOL is the base or quote token; if no valid pair is available, USD values remain unavailable. Token names, tickers and image URIs are fetched for the actual DBC mints through Helius DAS `getAssetBatch`. Total-supply valuation is labelled FDV, not circulating market cap.
- **Metadata:** `/api/upload-metadata` validates image headers and metadata fields, issues a short-lived size/MIME-restricted Pinata signed URL for direct browser-to-IPFS image upload, then pins the Metaplex JSON server-side through the existing `PINATA_JWT`.
- **Configuration:** `ACTIVE_CLUSTER` defaults to `devnet` and accepts the existing `NEXT_PUBLIC_SOLANA_CLUSTER` override. Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` live in `src/config/launchpad.ts` and remain empty until on-chain initialization. `PARTNER_FEE_CLAIMER` is set to the founder's public Trust Wallet Solana address; the Rewards admin card uses it as the only authorized partner signer. `DBC_CONFIG_ADDRESS` is a compatibility alias for the active cluster's config. Devnet RPC uses `HELIUS_API_KEY` when present or the public Solana Devnet endpoint; Mainnet requires the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`. No extra RPC environment variable or database is required.
- **Operator scripts:** `launchpad:init` builds and simulates a PoolConfig transaction by default, and submits only with `--submit` using a local Solana CLI keypair; `launchpad:claim` and `launchpad:migrate` are also dry-run/simulate-first commands. The legacy `launchpad:claim-scan` and `launchpad:migrate-check` commands remain read-only.

## Launch profile — targets, not verified deployment facts

The public config file records the requested launch profile for review: standard SPL, one billion tokens, six decimals, DAMM v2 migration, a 35 SOL quote-reserve threshold, a 0.01 SOL creation fee with 90/10 partner/Meteora allocation, quote-token fee collection, exponential 20% fee decaying over 120 slot periods to approximately 1.0068% (Meteora SDK-derived reduction factor 246; displayed fee floors to 1.00%), and intended creator/partner permanent-lock allocations of 50/50.

These values are **targets**. The current PoolConfig decoder verifies the owner, discriminator and published account layout, then checks WSOL quote mint, DAMM v2 migration, zero migration fee, no base-token migration threshold, the requested approximate 18/128.5243 SOL virtual market caps, no extra vesting, quote-token fee collection, slot activation, SPL Token, six decimals, one-billion fixed supply, non-default leftover receiver, immutable token/metadata authority, 50/50 creator/partner trading-fee split, 50/50 permanent-lock LP allocation, 0.01 SOL pool-creation fee, the 20% exponential scheduler over 120 one-slot periods with the SDK-derived 246 reduction factor, and the 35 SOL quote migration threshold. These account-level checks still do not prove a migrated DAMM v2 position is permanently locked; that requires reading the resulting position/escrow accounts. Do not display the target as a live or audited configuration.

Meteora applies a protocol share before the creator/partner split. With a 50/50 split of the remaining 80%, the period-120 fee is approximately 1.0068% before the protocol share; the on-chain display rounds down to 1.00% in basis points. Exact fee balances follow the deployed PoolConfig and swap math. Actual account state and the active PoolConfig govern; UI targets do not override them.

## Directory and responsive behaviour

The `/coins` screen is a client-side view over the same verified on-chain pool feed used by `/`. Search and filters never add local sample assets. “Newest” means the DBC activation slot (not a wall-clock creation timestamp); market-cap sorting uses total-supply FDV, not circulating market capitalization.

On phones at or below 640px, the app shell uses a compact logo/SOL-price/wallet header and a five-destination bottom navigation; the token war room has a sticky Chart / Buy-Sell / Trades & Info switcher, single-column panels and 16px form inputs to avoid iOS Safari zoom. Tablet and small-laptop widths from 640–1366px use a compact header when applicable and two-column discovery grids; the token swap desk is 320px wide from 901–1439px and 380px on 1440px+ desktops. At 1440px+, the launchpad surface is capped at 1440px and discovery grids expand to three columns. The global border-box model, min-width resets and root overflow guard remain active. CI runs Chromium-based Playwright checks across `/`, `/coins`, `/token/[mint]`, `/launch`, `/rewards` and `/portfolio` at 375×667 (iPhone 8 CSS viewport), 1024×768, 1280×720, 1366×768 and 1440×900. The suite checks document/body overflow, primary content and visible element bounds, responsive navigation and the mobile token switcher. A dedicated `/rewards` partner-card test also checks its 44px minimum action target and confirms the mocked wallet never signs or submits. These browser checks do not replace hands-on testing in physical iOS Safari or Trust Wallet's in-app browser.

## What is deliberately not enabled

The current branch has one scoped Mainnet write path: the `/rewards` partner admin card can create the reusable DBC PoolConfig after exact-transaction simulation and direct partner-wallet approval. It does not create a token or pool. Token pool creation, atomic first-buy, DBC swaps/sells, creator or partner fee claims, manual DAMM v2 migration, portfolio quick-sell and post-migration LP-lock claims remain disabled. The affected upstream `bigint-buffer@1.1.5` dependency is replaced by the repository-vendored pure-JavaScript compatibility package at `vendor/bigint-buffer` (local version `1.1.6`); it preserves the four BigInt/Buffer APIs consumed by the Solana SDKs and has regression coverage for large buffers and endianness.

Latest code-validation evidence: GitHub Actions run `49149196514` tested code commit `266f762094260f150f25cc78504e3771906f4bf0`. The complete Node job passed all 34 steps: clean install, lint, TypeScript, targeted regression tests, `npm test`, Next.js production build, both Chromium Playwright tests, full dependency audit and production-only audit. Both `npm audit` commands reported zero vulnerabilities. The responsive suite covers the partner Rewards card and six primary routes at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900. Secret scanning and lockfile synchronization passed. Rust checks had passed 14 of 15 substantive steps at the latest inspection; the host-only Solana integration-test compile was still running. Run `49148426512` on the previous code head completed all 19 Rust steps. The repository-vendored `bigint-buffer` package is a maintained compatibility fork, not an upstream patched release or an independent security audit. The required Snyk status is still failing with one test.

The Vercel preview for this branch is now READY at [welp-n3vdte8w0-jolse.vercel.app](https://welp-n3vdte8w0-jolse.vercel.app), commit `266f762094260f150f25cc78504e3771906f4bf0`; the Vercel required status is successful. A direct `/rewards` request returned HTTP 200 and the rendered preview identifies its network as DEVNET. This preview is not the production domain and does not prove a live DBC PoolConfig exists.

The public production domain has not been promoted to Stage 1. Vercel's current production deployment still points to `main` commit `cab1681599f63fd77b982a30d077940d8d6f00aa` (deployment `dpl_6NWeZfVqZnTJsopYSBoFnKx8doCL`). On `welpup.fun`, the root page responds with the existing MAINNET market-intelligence app, while `/rewards` and `/api/pools` currently return HTTP 404. The feature preview is separate. The subsequent docs-only branch head `49e053dc105973b0c9b8333f2a23d311c75530ae` did not receive its own preview because Vercel's Hobby build quota was exhausted.

The Devnet lifecycle job still fails before any Meteora transaction. Public `requestAirdrop` returned HTTP 500 and the optional bootstrap endpoint returned HTTP 429. The upstream `devnet-pow` flow requires at least 5,000 lamports in its payer before it can submit a proof-of-work claim; the ephemeral CI payer has 0 lamports, so the updated script stops before scanning faucet accounts or sending any claim. No Devnet PoolConfig, test mint, buy, sell or fee-claim signature was produced. `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` remain blank, and no Mainnet transaction has been submitted. The Rewards admin card only creates the reusable PoolConfig after the configured partner wallet approves it; it does not enable token launch/trading. See [the dependency security notes](docs/SECURITY_DEPENDENCIES.md) for the local compatibility implementation and its maintenance constraints.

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
npm test
npm run test:meteora-dbc
npm run test:launchpad-economics
npm run test:launchpad-metadata
npm run test:launchpad-contract
npm run build
```

Read [docs/README.md](docs/README.md), [docs/METEORA_DBC_INTEGRATION.md](docs/METEORA_DBC_INTEGRATION.md) and [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) before modifying protocol paths.

Digital assets can lose all value. WELP UP is software, not an investment adviser, broker, custodian or guarantee of execution.
