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

Latest verified CI evidence (13 December 2026): run `49144834526` tested code commit `3dbb8d47a7c7c4f79714c2c6dfd854dd51cb4497`. The full `node-check` passed: `npm ci`, lint, TypeScript, all named regression suites, `npm test`, the Next.js production build, Chromium responsive browser test, full dependency-audit report and production `npm audit`. Playwright passed at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900; the mocked partner wallet recorded zero signing/submission calls. Both npm audit reports showed zero vulnerabilities. The branch replaces upstream `bigint-buffer@1.1.5` with the repository-local `file:vendor/bigint-buffer` pure-JavaScript compatibility package (local version `1.1.6`), preserving the four Solana SDK API functions without loading the vulnerable native implementation. This is a maintained local fork, not an upstream patched release or an independent security audit; see [SECURITY_DEPENDENCIES.md](SECURITY_DEPENDENCIES.md). Secret scanning and lockfile synchronization passed. The Rust job remained in progress at the last check (14 of 18 steps passed). The separate required Snyk status remains red with one failed check; do not bypass or silence it.

The latest Devnet lifecycle job still fails before any Meteora transaction is sent. Public `requestAirdrop` returns HTTP 500, the optional bootstrap endpoint returns HTTP 429, and the checked official difficulty-3 PoW faucet tiers have no funded reward balances. The ephemeral payer remains at zero lamports; no PoolConfig, test mint, buy, sell or fee-claim signature was produced. `DEVNET_DBC_CONFIG` remains blank. The Vercel check reports a deployment rate limit with a 24-hour retry window, so there is no verified preview deployment for this branch. No Mainnet transaction was submitted.

Before enabling token transactions: obtain a permitted Devnet test balance without using Mainnet funds or persisting a private key; complete and verify the full Devnet create/buy/sell/creator-claim/partner-claim/migration lifecycle; independently reconcile the still-failing Snyk required check against the local compatibility fork (a clean npm audit is not a substitute for that approval); review the PoolConfig economics; and prove the DAMM v2 position/escrow lock state.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
