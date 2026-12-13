# WELP UP launchpad release gates

**Updated:** 13 December 2026. A page, draft or config target is not evidence of a working on-chain protocol transaction.

## Every change

- npm clean install, ESLint with zero warnings, TypeScript strict check, relevant regression tests and Next.js production build.
- Full and production-only `npm audit --audit-level=moderate` gates plus Snyk review without unresolved blocking findings; if a vulnerable upstream package is replaced by repository-vendored code, test and review that source as a maintained fork rather than treating `npm audit` output alone as proof of safety.
- Secret scanning; no keys in source, client chunks, logs or public config.
- Playwright Chromium viewport regression for `/`, `/coins`, `/token/[mint]`, `/launch`, `/rewards` and `/portfolio` at 375×667, 1024×768, 1280×720, 1366×768 and 1440×900; assert no horizontal overflow, in-bounds primary content/visible elements, correct mobile navigation and token switcher, and a 44px `/rewards` admin action. Separately test Trust Wallet and physical iOS Safari before wallet-flow production promotion.
- README, roadmap, architecture, limits and integration docs updated in the same PR.

## RPC and configuration

- Helius endpoint is HTTPS and uses the existing `HELIUS_RPC_URL` / `HELIUS_API_KEY` names.
- PoolConfig account exists on the intended cluster, is owned by Meteora DBC program, and matches the published discriminator/layout.
- PoolConfig public address and the RPC endpoint target the same cluster.
- Every requested config parameter is independently decoded: quote mint, token standard, decimals, fixed supply, authorities, migration option and quote/base thresholds, zero migration fee, start/migration Q64.64 prices and ascending curve liquidity points, fee scheduler and activation type, quote collection, pool-creation fee, creator/partner trading split, permanent-lock and vesting allocations.

## Metadata upload

- Server-side signature/size validation confirms PNG/JPEG/WEBP/GIF and size no more than 5 MB before creating a signed URL restricted to that MIME and size.
- Browser uploads the image directly to Pinata with the short-lived signed URL; no Pinata JWT is returned to the client.
- Server pins the Metaplex-style JSON with the existing `PINATA_JWT`; metadata fields and social URLs are revalidated.
- Returned CIDs are valid and metadata URI is within Metaplex token-metadata length limits.
- Pinning a URI is not described as mint or pool creation.

## Pool and trade data

- Pool accounts pass owner/discriminator/config validation.
- Reserve, price and FDV arithmetic is tested with integer fixtures.
- Trades require a successful parsed transaction and actual vault token-balance deltas.
- Zero-trade pools show an empty history state. No fake candles or fills.
- The DBC migration flag is not used as proof of DAMM v2 LP locking.

## Scoped Mainnet PoolConfig creation

- Mainnet admin card is rendered only while `MAINNET_DBC_CONFIG` is empty.
- The current connected address must equal `PARTNER_FEE_CLAIMER`; no server-side signer or WalletConnect project ID is used.
- Build `createConfig2` from the shared target builder, set fee claimer and leftover receiver to the partner key, and obtain the rent/fee estimates from the exact transaction.
- Simulate before requesting wallet approval; confirm the signature and re-fetch the PoolConfig on Mainnet; verify fee claimer, quote mint, migration threshold, exponential fee schedule, fee split and permanent-lock allocations.
- Copy the verified public address into `MAINNET_DBC_CONFIG` and redeploy before claiming the active Mainnet config is ready.

## Transaction enablement

Before enabling pool creation, atomic initial buy, swap, claims or migration:
1. The current DBC SDK dependency graph passes audit and Snyk.
2. SDK calls are mapped to the current Solana Kit Wallet Standard bridge.
3. Any mint/position signer is generated in browser memory only.
4. The exact serialized transaction is simulated on the intended cluster before wallet approval.
5. Devnet create, first buy, subsequent buy, sell, creator claim, partner claim, migration and resulting account/position verification pass.
6. Post-migration DAMM v2 position/escrow proves creator and partner lock amounts and unlock conditions.
7. Independent security review and explicit production operator approval are recorded.

## Production promotion

- CI green at the exact merge commit; secret and dependency scans pass.
- Existing Helius/Pinata secrets are configured in the production/preview environments in which the feature is being tested.
- Preview route checks pass; Vercel daily deployment quota permits the build.
- Verify the exact main SHA behind `welpup.fun`, record rollback target and list remaining disabled transaction surfaces.
