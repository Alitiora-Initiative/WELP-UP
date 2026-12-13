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

The previous SDK transaction branch failed production dependency/Snyk checks and did not demonstrate full Devnet lifecycle evidence. Current main branch does not use that dependency for signing. Before enabling transactions, use an audited pinned SDK graph, Wallet Standard adapter, exact transaction simulation, full Devnet create/buy/sell/claim/migrate lifecycle, independent PoolConfig economics review and DAMM v2 position/escrow lock verification.

## Deployment

- [ ] Existing Helius RPC URL/key configured in Vercel Sensitive variables.
- [ ] Existing Pinata JWT configured in Vercel Sensitive variables.
- [ ] Public `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` set in source only after their matching on-chain PoolConfig accounts are created and verified. `PARTNER_FEE_CLAIMER` is already set to the supplied public Trust Wallet address.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
