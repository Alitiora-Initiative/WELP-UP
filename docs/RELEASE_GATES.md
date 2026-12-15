# WELP UP launchpad release gates

**Updated:** 14 December 2026. A page, draft or config target is not evidence of a working on-chain protocol transaction.

## Every change

- npm clean install, ESLint with zero warnings, TypeScript strict check, relevant regression tests and Next.js production build.
- Production dependency audit and Snyk review without unresolved blocking findings.
- Secret scanning; no keys in source, client chunks, logs or public config.
- Responsive route checks; README, roadmap, architecture, limits and integration docs updated in the same PR.

## RPC and configuration

- Helius endpoint is HTTPS and uses the existing `HELIUS_RPC_URL` / `HELIUS_API_KEY` names.
- PoolConfig account exists on the intended cluster, is owned by Meteora DBC program, and matches the published discriminator/layout.
- Meteora's inline `PoolFeesConfig.dynamicFee` struct is checked through `initialized`; `0` means disabled. Object non-nullness is not evidence that a separate dynamic/volatility fee is active.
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

## Transaction enablement

Before enabling these actions on Mainnet (the public wallet bridge in this milestone is restricted to Devnet):
1. The current DBC SDK dependency graph passes audit and Snyk.
2. SDK calls are mapped to the current Solana Kit Wallet Standard bridge.
3. Any mint/position signer is generated in browser memory only.
4. The exact serialized transaction is simulated on the intended cluster before wallet approval.
5. **Complete on 14 December 2026:** the isolated Stage 1 workflow reused the existing passed Blitz evidence and completed the Titan-only funded lifecycle: Titan config verification, test pool creation with atomic first buy, follow-up buy/sell, creator/partner fee claims, both-tier pool/detail/candles APIs, and a constructed-but-not-submitted DAMM v2 migration transaction. The certification archive records both tiers and the workflow must not repeat their swaps/claims.
6. A separate approved Devnet migration test must then verify the resulting DAMM v2 position/escrow and prove creator and partner lock amounts and unlock conditions before migration can be exposed to users.
7. Independent security review, mobile wallet handoff tests, explicit production operator approval and an auditable Mainnet rollback target are recorded.


## Interrupted Stage 1 run recovery

- A rerun first validates a configured `DEVNET_DBC_CONFIG` address, when present.
- If the address is blank, the runner scans recent confirmed transactions for the persistent Devnet signer and looks for an account owned by the Meteora DBC program with the PoolConfig discriminator.
- Candidate accounts are decoded and checked against the expected fee claimer, WSOL quote mint, DAMM v2 migration option, fee scheduler, disabled dynamic-fee initialized byte, 0.01 SOL creation fee, the matching SDK-derived quote-reserve threshold (14.617236932 SOL for Blitz or 30.995538807 SOL for Titan) and QuoteToken fee collection. The archived legacy 35 SOL threshold is not accepted as either current tier config.
- A matching account is reused. A candidate that cannot be decoded or fails validation causes a fail-closed stop; the runner must not create a duplicate in that situation.
- A new PoolConfig is created only when no matching recent on-chain config is found. Any create-config transaction spends Devnet SOL, so reruns must not blindly create another config.
- Before creating a pool, the runner scans recent confirmed payer transactions for DBC pool accounts matching the verified config and payer as creator. It also derives pool PDAs from confirmed DBC transaction token-balance metadata if account indexing lags. It reuses exactly one decoded, non-migrated pool with positive base and quote reserves; if transaction evidence indicates a pool exists but its PDA is unavailable/invalid, or multiple pools match, it fails closed rather than creating a duplicate.
- A newly confirmed atomic pool/first-buy transaction is logged before read-back; the runner retries the pool read and reports its transaction signature, expected PDA/mint and last RPC diagnostic if still unavailable.
- After the full lifecycle, API, lint, TypeScript, Node test suite and production build all pass, the workflow commits a public non-secret Devnet certification record with the actual mint, pool and transaction signatures. The `/devnet-evidence` page displays it as `DEVNET · TEST ONLY` with Devnet explorer links, separately from live token discovery. Failed/partial runs must never be marked passed; Mainnet promotion does not erase the Devnet proof archive.
- The workflow preserves all remote branches. Branch cleanup is a separate, explicitly reviewed maintenance operation.

## Mainnet dual-tier promotion (Blitz / Titan)

Before creating or enabling either Mainnet PoolConfig:

- The product tier targets must match [LAUNCH_TIERS.md](LAUNCH_TIERS.md): Blitz targets 35 SOL graduation FDV with a creator-selected positive supply up to one billion; Titan targets 85 SOL graduation FDV with a fixed one-billion supply.
- Code and API field names must distinguish token supply, FDV/market cap, live quote reserve and `migration_quote_threshold`. A DBC quote-reserve threshold must never be described as an FDV target.
- The one-billion-token, six-decimal Blitz PoolConfig and its 35 SOL graduation FDV / 14.617236932 SOL quote-reserve threshold have been SDK-derived and verified on Devnet. Before enabling creator-selected variants, test minimum, middle and maximum positive whole-token supplies for every supported decimal value with separate immutable PoolConfigs; reject zero supply and values above one billion.
- Titan's one-billion-token, six-decimal PoolConfig, 28 SOL initial FDV, 85 SOL graduation FDV, generated migration price, curve points and 30.995538807 SOL quote-reserve threshold have been independently checked against SDK output and on-chain Devnet state. Its own token/pool buy-sell/API lifecycle remains a separate release gate.
- Each supported configuration must use the reviewed 0.01 SOL creation fee, fee collection/split and the creator-approved 99% timestamp anti-sniper schedule. Validate 1, 2, 3, 4 and 5 minute durations; linear and exponential modes; 1%, 1.5%, 2% and custom ending-fee caps up to 15%. Compare the SDK-derived effective terminal rate and reject any schedule whose actual ending rate exceeds the creator-selected cap or falls below 1%. Keep the immutable authority option, DAMM v2 migration and intended 1.00% (100 bps) migrated-pool fee separate. Do not reuse the Stage 1 harness's migrated-pool fee option without review.
- The 50/50 creator/partner DAMM v2 LP allocation must be verified from the actual migrated position/escrow accounts and lock conditions. Config targets alone are insufficient.
- Blitz and Titan Mainnet PoolConfig accounts must be created and read back independently; the UI must show a tier as available only when its own network-specific config passes every check. Any additional per-supply profile must be represented honestly in launch selection and discovery.
- Public coin discovery and token pages must read the tier from the verified on-chain config, retain Devnet proof history as clearly labelled test records, and never merge Devnet and Mainnet records into one unqualified feed.
- Mainnet activation requires CI, security/dependency review, production preview checks, explicit operator approval and a recorded rollback target. Until approval, `ACTIVE_CLUSTER` remains `devnet` and Mainnet config addresses remain empty.

## Production promotion

- CI green at the exact merge commit; secret and dependency scans pass.
- Existing Helius/Pinata secrets are configured in the production/preview environments in which the feature is being tested.
- Preview route checks pass; Vercel daily deployment quota permits the build.
- Verify the exact main SHA behind `welpup.fun`, record rollback target and list remaining disabled transaction surfaces.
