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

Latest verified code-validation evidence (13 December 2026): GitHub Actions run `49148426512` tested commit `b41fced6cf45e17ea55637aacb207cc1f9c00368`. The complete Node job passed all 34 steps: `npm ci`, lint, TypeScript, targeted regression suites, `npm test`, Next.js production build, the Chromium responsive Playwright suite, full dependency audit and production-only audit. Both Playwright tests passed: the partner admin card remained in bounds at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900 with a 44px minimum action target and zero mocked wallet signing/submission calls; the primary routes `/`, `/coins`, `/token/[mint]`, `/launch`, `/rewards` and `/portfolio` passed at all five viewports. Full and production `npm audit` each reported zero vulnerabilities. Secret scanning and lockfile synchronization passed. The Rust job had passed 14 of 15 substantive steps and was still compiling the host-only Solana integration tests at the time of this update; do not record the Rust job as complete until GitHub reports success. The required Snyk status still reports one failed test and must not be bypassed or silenced.

The latest Devnet lifecycle job (run `49148426512`) failed before any Meteora transaction was sent. Public `requestAirdrop` returned HTTP 500 and the optional bootstrap endpoint returned HTTP 429. The Helius `getProgramAccountsV2` search used exact 17-byte Anchor `Difficulty` discriminator and difficulty-byte filters, a 10,000-account page limit and a 20-page cap. Each allowed difficulty tier (3, 2 and 1) still returned a next-page cursor at the cap; the incomplete scans were discarded rather than treated as exhaustive. The bounded 18-combination fallback found no funded source account. The ephemeral payer remained at zero lamports, and no PoolConfig, test mint, buy, sell or fee-claim signature was produced. This does not prove every public faucet is empty; it means no funded faucet was verified within the bounded search. `DEVNET_DBC_CONFIG` remains blank. The Vercel required status reports the Hobby deployment rate limit, so there is no verified preview deployment for the latest branch head. No Mainnet transaction was submitted.

Before enabling token transactions: obtain a permitted Devnet test balance without using Mainnet funds or persisting a private key; complete and verify the full Devnet create/buy/sell/creator-claim/partner-claim/migration lifecycle; independently reconcile the still-failing Snyk required check against the local compatibility fork (a clean npm audit is not a substitute for that approval); review the PoolConfig economics; and prove the DAMM v2 position/escrow lock state.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
