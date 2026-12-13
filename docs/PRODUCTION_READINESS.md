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

Latest verified CI evidence (13 December 2026): run `49149196514` tested commit `266f762094260f150f25cc78504e3771906f4bf0`. The complete Node job passed all 34 steps, including `npm ci`, lint, TypeScript, regression tests, `npm test`, Next.js production build, both responsive Chromium Playwright tests, full dependency audit and production-only audit. Both npm audits reported zero vulnerabilities. Secret scanning and lockfile synchronization passed. Rust checks had passed 14 of 15 substantive steps at the latest inspection, with host-only Solana integration-test compilation still running; the previous run `49148426512` completed all 19 Rust steps successfully. The required Snyk status is still failing one test and is not waived.

The Vercel preview for the feature branch is READY at [https://welp-n3vdte8w0-jolse.vercel.app](https://welp-n3vdte8w0-jolse.vercel.app), built from commit `266f762094260f150f25cc78504e3771906f4bf0`; GitHub's Vercel required status is successful. The `/rewards` route returned HTTP 200 and rendered the DEVNET network indicator. This is a feature preview, not a production deployment or evidence that a Devnet PoolConfig exists.

The production domain remains on Vercel deployment `dpl_6NWeZfVqZnTJsopYSBoFnKx8doCL`, main-branch commit `cab1681599f63fd77b982a30d077940d8d6f00aa`. A direct production check returned HTTP 404 for `/rewards` and `/api/pools`; the root page still serves the existing MAINNET market-intelligence application. Stage 1 has not been promoted to production. The current documentation-only head `f80969211335809d76254b7b88fc1ff13a828aff` has no new preview deployment because Vercel's Hobby build quota was exhausted.

The latest Devnet lifecycle job failed before any Meteora transaction. Public `requestAirdrop` returned HTTP 500 and the optional bootstrap endpoint returned HTTP 429. The official upstream `devnet-pow` claim flow requires at least 5,000 lamports in its payer before it can submit a proof-of-work claim; the ephemeral CI wallet remained at zero. The revised E2E now stops immediately with that precise reason rather than running a large faucet scan without transaction-fee funds. No Devnet PoolConfig, mint, buy, sell or fee-claim signature was produced. `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` remain blank, and no Mainnet transaction was submitted.

Before enabling token transactions: obtain a permitted Devnet test balance without using Mainnet funds or persisting a private key; complete and verify the full Devnet create/buy/sell/creator-claim/partner-claim/migration lifecycle; independently reconcile the still-failing Snyk required check against the local compatibility fork (a clean npm audit is not a substitute for that approval); review the PoolConfig economics; and prove the DAMM v2 position/escrow lock state.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
