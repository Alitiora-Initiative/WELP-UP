# WELP UP launchpad production readiness

**Updated:** 13 December 2026. This checklist reports actual release evidence and outstanding prerequisites, not intended product settings.

## Current implementation

- Responsive DBC discovery homepage, metadata preparation page, token war room, fee telemetry dashboard and wallet holdings page.
- Helius JSON-RPC read paths for PoolConfig, DBC pools, mint supply, token accounts, signatures and parsed transactions.
- Pinata signed direct-image upload (max 5 MB) plus server-pinned metadata JSON, using the existing `PINATA_JWT` without exposing it to the browser.
- DBC reserve, Q64.64 spot price, total-supply FDV, migration progress, fee telemetry and full supported PoolConfig read-profile validation based on on-chain account bytes.
- Existing Wallet Standard auto-detection remains the user wallet integration; Trust Wallet’s in-app Solana provider is supported for the Mainnet admin config transaction.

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

Latest completed audit evidence (13 December 2026, after lockfile refresh): `npm ci`, lint, TypeScript, all named regression tests, `npm test`, Next.js production build, secret scanning and the Rust check job pass. Patched resolutions are `bn.js` 5.2.5, `cross-spawn` 7.1.1 and nested `minimatch` 11.0.10; SPL Token is 0.4.15. The production audit now reports one high-severity root advisory: `bigint-buffer` 1.1.5, inherited via `@solana/buffer-layout-utils` and used by `@solana/spl-token` / Meteora SDKs. No patched `bigint-buffer` release is published, so the production audit remains red. The Snyk PR check also remains failing. Do not bypass or silence either gate.

The real Devnet E2E job fails before any Meteora transaction is sent. Public `requestAirdrop` returned HTTP 500, the optional Solana bootstrap endpoint returned HTTP 429, and the checked official difficulty-3 PoW faucet tiers had zero funded balances. The test wallet remained at zero SOL; no PoolConfig, test mint, buy, sell or fee-claim signature was produced. `DEVNET_DBC_CONFIG` therefore remains blank. No Mainnet transaction was submitted.

Before enabling token transactions, obtain a permitted Devnet test balance without using Mainnet funds or persisting a private key, complete and verify the full Devnet create/buy/sell/creator-claim/partner-claim/migration lifecycle, resolve the SDK dependency audit/Snyk findings with vendor-supported fixed versions, independently review the PoolConfig economics and prove DAMM v2 position/escrow lock state.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
