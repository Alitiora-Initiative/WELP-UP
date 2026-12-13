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

Latest verified CI evidence (13 December 2026): run `49148426512` tested code commit `b41fced6cf45e17ea55637aacb207cc1f9c00368`. The complete Node job passed all 34 steps: `npm ci`, lint, TypeScript, targeted regression suites, `npm test`, Next.js production build, both Chromium responsive Playwright tests, full dependency audit and production-only audit. The Playwright suite verified the partner admin card and six primary routes at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900. Both `npm audit` commands reported zero vulnerabilities. The Rust job passed all 19 steps, including formatting, Clippy, vault and treasury unit tests, and host-only Solana integration-test compilation. Secret scanning and lockfile synchronization passed. The required Snyk check is not green (the previous code-head result reported one failed test; the current documentation-head check is pending). Vercel's required status is blocked by the Hobby deployment rate limit.

The latest Devnet lifecycle job failed before any Meteora transaction was sent. Public `requestAirdrop` returned HTTP 500 and the optional bootstrap endpoint returned HTTP 429. The Helius `getProgramAccountsV2` search used 10,000-account pages with a 20-page cap for each allowed difficulty, filtered by account size, Anchor `Difficulty` discriminator and difficulty byte. Difficulty tiers 3, 2 and 1 each returned another cursor at the cap, so incomplete results were discarded. The bounded 18-combination fallback found no funded source account. The ephemeral payer remained at zero lamports; no PoolConfig, test mint, buy, sell or fee-claim signature was produced. This does not prove every public faucet is empty; no funded faucet was verified within the bounded search. `DEVNET_DBC_CONFIG` remains blank. No Mainnet transaction was submitted, and the latest branch head has no verified preview deployment because Vercel is rate-limited.

Before enabling token transactions: obtain a permitted Devnet test balance without using Mainnet funds or persisting a private key; complete and verify the full Devnet create/buy/sell/creator-claim/partner-claim/migration lifecycle; independently reconcile the still-failing Snyk required check against the local compatibility fork (a clean npm audit is not a substitute for that approval); review the PoolConfig economics; and prove the DAMM v2 position/escrow lock state.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
