# WELP UP launchpad production readiness

**Updated:** 13 December 2026. This checklist reports actual release evidence and outstanding prerequisites, not intended product settings.

## Current implementation

- Responsive DBC discovery homepage, metadata preparation page, token war room, fee telemetry dashboard and wallet holdings page.
- Helius JSON-RPC read paths for PoolConfig, DBC pools, mint supply, token accounts, signatures and parsed transactions.
- Pinata signed direct-image upload (max 5 MB) plus server-pinned metadata JSON, using the existing `PINATA_JWT` without exposing it to the browser.
- DBC reserve, Q64.64 spot price, total-supply FDV, migration progress, fee telemetry and full supported PoolConfig read-profile validation based on on-chain account bytes.
- Existing Wallet Standard auto-detection remains the user wallet integration; Trust Wallet’s in-app Solana provider is supported for the Mainnet admin config transaction.
- CI now runs a Playwright Chromium layout smoke test for `/rewards` at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900. It asserts card/action visibility, no horizontal overflow and a minimum 44px action target while a mock partner provider records zero signing or submission calls; physical iOS Safari and Trust Wallet browser testing remain manual release checks.

## Current external prerequisites

The Vercel project environment inventory checked while preparing this branch contained no variables named `HELIUS_RPC_URL`, `HELIUS_API_KEY` or `PINATA_JWT`. Their values were not requested or read. Until the existing secrets are configured under these names, the Helius and Pinata routes return explicit configuration errors. No new environment variable or database is required by this branch.

## Scoped Mainnet admin operation

- `/rewards` displays the Mainnet config initializer while `MAINNET_DBC_CONFIG` is empty. The connected address must equal `PARTNER_FEE_CLAIMER`.
- The card builds Meteora `createConfig2`, extracts the real config rent from the instruction, reads the current transaction fee estimate, simulates before wallet approval and confirms/decodes the created account on Mainnet.
- The resulting public address is saved locally for the current browser and shown with a copy action. The source constant `MAINNET_DBC_CONFIG` remains empty until an operator copies the verified address into `src/config/launchpad.ts` and deploys that update.
- This does not initialize a token mint/pool, activate Mainnet pool discovery, or enable trading/fee claims.

## Not production-enabled

- DBC create/mint, atomic first buy, buy/sell swaps.
- Creator/partner fee claims or automatic partner fee harvesting.
- DAMM v2 migration submit.
- Portfolio quick-sell.
- Anti-sniper live countdown before actual activation slot and configured scheduler are independently decoded.
- “100% LP locked” display until DAMM v2 position/escrow data proves it.

## Dependency and protocol gates

The completion branch pins the Meteora DBC SDK, CP-AMM SDK, web3.js, SPL Token, BN.js, Decimal.js and Lightweight Charts. It includes reviewed config/transaction builders and Wallet Standard/Trust signing adapters, but those builders are not yet enabled as token-trading UI.

Latest verified CI evidence (13 December 2026): run `49145161551` tested code commit `75368ee906e33bf7da7d413dbbe28178e66c43f9`. The complete `node-check` passed: `npm ci`, lint, TypeScript, regression suites, `npm test`, Next.js production build, Chromium responsive browser tests, full dependency-audit reporting and production `npm audit`. Both Playwright tests passed: the partner admin card remained in bounds at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900 with a 44px minimum action target and zero mocked wallet signing/submission calls; the primary routes `/`, `/coins`, `/token/[mint]`, `/launch`, `/rewards` and `/portfolio` also passed at all five viewports, including the mobile navigation and token switcher assertions. Full and production npm audits each reported zero vulnerabilities. Secret scanning and lockfile synchronization passed. The branch replaces upstream `bigint-buffer@1.1.5` with the repository-local `file:vendor/bigint-buffer` pure-JavaScript compatibility package (local version `1.1.6`), preserving the four API functions consumed by the Solana SDKs without loading the vulnerable native implementation. This is a maintained local fork, not an upstream patched release or an independent security audit; see [SECURITY_DEPENDENCIES.md](SECURITY_DEPENDENCIES.md).

The latest completed code-validation run `49145419331` tested code commit `fd04961a1d44c3f36d1f5bbf6f05470218c94d29`, which adds shared graduation-FDV validation. Subsequent commits on the feature branch only refreshed readiness documentation and triggered a new workflow run. Its full Node job passed, including the exact 35 SOL migration quote-threshold regression, configured initial/graduation valuation checks, the six-route/five-viewport Playwright suite, clean production build and both zero-vulnerability npm audit gates. Secret scanning and lockfile synchronization passed. The Rust job in run `49145419331` completed successfully, including formatting, Clippy, unit tests for the vault and launchpad treasury crates, and compilation of the host-only Solana integration tests. The required Snyk status remains failing one test and must not be bypassed or silenced.

The latest Devnet lifecycle job failed before any Meteora transaction was sent. Public `requestAirdrop` returned HTTP 500 and the optional bootstrap endpoint returned HTTP 429. The earlier funding implementation probed only 18 hard-coded difficulty/reward combinations; the current implementation now uses Helius `getProgramAccountsV2` with a 10,000-account page limit and cursor-based pagination (up to 20 pages per difficulty), filtering by 17-byte size, the exact Anchor `Difficulty` discriminator and the allowed difficulty byte. It scans difficulty 3, then 2, then 1; if one tier exceeds the cap, that incomplete tier is discarded and the next tier is still checked. It validates each account's owner/discriminator/Borsh fields and canonical PDA, then checks source balances in a batched RPC call. Pagination continues until the provider returns a null cursor; a bounded common-tier probe remains only as a fallback when the RPC V2 method is unavailable. A successful funded discovery and full lifecycle have not yet been demonstrated; the ephemeral payer remained at zero in the last completed run, and no PoolConfig, test mint, buy, sell or fee-claim signature was produced. `DEVNET_DBC_CONFIG` remains blank. The Vercel check reports a deployment rate limit with a 24-hour retry window, so there is no verified preview deployment for the latest branch head. No Mainnet transaction was submitted.

Before enabling token transactions: obtain a permitted Devnet test balance without using Mainnet funds or persisting a private key; complete and verify the full Devnet create/buy/sell/creator-claim/partner-claim/migration lifecycle; independently reconcile the still-failing Snyk required check against the local compatibility fork (a clean npm audit is not a substitute for that approval); review the PoolConfig economics; and prove the DAMM v2 position/escrow lock state.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
