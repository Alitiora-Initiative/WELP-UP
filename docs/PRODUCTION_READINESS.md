# WELP UP launchpad production readiness

**Updated:** 14 December 2026. This checklist reports actual release evidence and outstanding prerequisites, not intended product settings.

## Current implementation

- Responsive DBC discovery homepage, metadata preparation page, token war room, fee telemetry dashboard and wallet holdings page.
- Helius JSON-RPC read paths for PoolConfig, DBC pools, mint supply, token accounts, signatures and parsed transactions.
- Pinata signed direct-image upload (max 5 MB) plus server-pinned metadata JSON, using the existing `PINATA_JWT` without exposing it to the browser.
- DBC reserve, Q64.64 spot price, total-supply FDV, migration progress, fee telemetry and full supported PoolConfig read-profile validation based on on-chain account bytes.
- Existing Wallet Standard adapter remains the user wallet integration.


## Stage 1 Devnet status

The manual Stage 1 runner is implemented, but a complete on-chain certification is still outstanding. The first attempt submitted the Meteora DBC PoolConfig creation transaction and stopped during read-back verification because the script incorrectly treated the inline `DynamicFeeConfig` object as enabled. The corrected check uses `dynamicFee.initialized === 0` for the disabled state.

The Stage 1 recovery path now checks an already configured PoolConfig first, then searches the persistent Devnet signer's recent confirmed transactions for the previous config before it considers creating another. It reuses only an account whose program owner, discriminator and decoded settings match the expected Devnet profile; otherwise it fails closed. The workflow preserves unrelated remote branches.

A later preview deployment of the corrected code reached Vercel `READY` after its TypeScript check and 38-page generation completed. This is build evidence only, not evidence that the full on-chain lifecycle has passed. The next release gate is a manually dispatched Stage 1 run on Devnet with at least 0.05 SOL at the persistent test signer. The workflow will test config recovery, pool create/first-buy, follow-up buy, sell, fee claims, pool APIs and migration-builder construction; it will not submit DAMM v2 migration.

## Current external prerequisites

The Vercel project environment inventory checked while preparing this branch contained no variables named `HELIUS_RPC_URL`, `HELIUS_API_KEY` or `PINATA_JWT`. Their values were not requested or read. Until the existing secrets are configured under these names, the Helius and Pinata routes return explicit configuration errors. No new environment variable or database is required by this branch.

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
- [ ] After successful Stage 1, commit the verified public `DEVNET_DBC_CONFIG` address to source; keep `MAINNET_DBC_CONFIG` empty and preserve the existing Mainnet `PARTNER_FEE_CLAIMER` constant.
- [ ] All CI checks pass at the intended release commit.
- [ ] Vercel preview and production builds complete.
- [ ] Verify the deployed commit SHA and `welpup.fun` alias.
- [ ] Record rollback target and every disabled transaction flow.
