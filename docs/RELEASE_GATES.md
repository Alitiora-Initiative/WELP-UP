# WELP UP launchpad release gates

**Updated:** 15 December 2026. A page, draft, CLI plan or config target is not evidence of a working on-chain protocol transaction.

## Every change

- Clean npm install, ESLint with zero warnings, TypeScript strict check, full Node test suite and Next.js production build.
- Production dependency audit and secret scanning with no unresolved blocking findings.
- Responsive route and Trust Wallet mobile-handoff checks; update README, roadmap, architecture, limits and integration docs when product scope changes.
- Verify the exact Git commit deployed to Production and record a rollback target.

## Current cluster and release boundary

- Source `main` is pinned to `ACTIVE_CLUSTER = mainnet-beta`.
- Mainnet read-only telemetry is separate from the partner-only Mainnet PoolConfig initializer.
- The initializer may create only one immutable Meteora `create_config2` PoolConfig for the exact configured partner wallet. It is not a launch or pool-creation action.
- Mainnet token creation, trading-pool creation, swaps, DBC trading-fee claims and DAMM v2 migration submission remain disabled.
- Historical Devnet lifecycle receipts stay labelled as Devnet test evidence and must not be merged with Mainnet records.

## RPC and configuration

- Server RPC uses HTTPS and targets Mainnet. Helius credentials remain server-only; never expose them through `NEXT_PUBLIC_` variables or browser bundles.
- The browser uses the same-origin `/api/mainnet-config/rpc` route for the partner admin flow, not the public browser RPC endpoint.
- The proxy must require a valid same-origin `Origin`, bounded JSON bodies, an explicit JSON-RPC method allowlist and a request rate limit.
- `getBalance` is restricted to the configured partner wallet. `getProgramAccounts` is restricted to Meteora DBC accounts filtered by the expected PoolConfig size and fee-claimer at byte offset 40.
- Transaction simulation and broadcast must accept only the exact SDK-built transaction shape: fixed compute-unit limit followed by exactly one Meteora DBC `create_config2` instruction; exact partner payer/fee-claimer/leftover receiver; WSOL quote mint; expected System Program, event-authority PDA and DBC program accounts; only partner and ephemeral config signers; valid signatures before broadcast; preflight enabled; no priority-fee or extra instructions.
- The endpoint must reject pool initialization, swaps, fee claims, migrations, arbitrary CPI and any unrelated instruction.
- A deployment smoke check must call `getGenesisHash` through the same-origin proxy and match the official Solana Mainnet genesis hash. A 404 HTML response is a hard stop, not a successful RPC response.

## Mainnet PoolConfig preparation

- The partner fee-claimer wallet must exactly match `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr` and use `solana:mainnet`.
- Before prompting the wallet, check for an exact existing PoolConfig, build from the pinned Meteora SDK, simulate, quote account rent, quote the exact message fee, read wallet balance and show any funding gap.
- The ephemeral config-account keypair may exist in browser memory only. The partner wallet is the payer, fee claimer and leftover receiver.
- The user must inspect the transaction in Trust Wallet and explicitly approve it. WELP must verify the resulting signature and decode the created config. An uncertain submission must not be retried until the signature is inspected.
- The separate 0.01 SOL per-pool creation fee is not charged during PoolConfig initialization.

## Tier profile invariants

- Blitz: initial FDV target 18 SOL; graduation FDV target 35 SOL; creator-selected positive whole-token supply up to 1,000,000,000; 6–9 base decimals; current quote-reserve threshold 14.617236932 SOL.
- Titan: initial FDV target 28 SOL; graduation FDV target 85 SOL; fixed 1,000,000,000 whole tokens; 6–9 base decimals; current quote-reserve threshold 30.995538807 SOL.
- DBC quote-reserve thresholds are not FDV targets. Never use the archived 35 SOL quote-reserve threshold as the current Blitz or Titan threshold.
- Anti-sniper starts at 99%, uses a creator-selected 1–5 minute timestamp schedule, and allows linear or exponential decay. The actual SDK-derived ending fee must be at least 1% and never exceed the creator-selected 1%–5% cap.
- The DBC config encodes a 50% creator / 50% partner allocation of the post-protocol trading-fee share. With Meteora's 20% protocol share, the documented gross split is 40% creator / 40% partner / 20% protocol.
- The 0.01 SOL pool-creation fee is split 0.009 SOL partner / 0.001 SOL Meteora.
- The intended post-migration DAMM v2 LP allocation is 50% partner-locked / 50% creator-locked. This remains a target until real position and escrow accounts prove the deposited amounts and unlock conditions.

## WELP trading terminal release gates

The `/trade` page is an interface preview only. It consumes the verified WELP `/api/pools` directory and must not list arbitrary mint addresses or historical Devnet-only assets. No Mainnet order quote, signing or broadcast is enabled by the interface release.

Before a DBC Mainnet trade is enabled:
- Verify the WELP PoolConfig and VirtualPool owner, config association, base mint, quote mint, decimals, vaults, fee scheduler and active non-migrated state.
- Build the exact quote and swap transaction using the pinned Meteora DBC SDK; check amount-in bounds and minimum output.
- Display source slot, quote age, minimum output, slippage, price impact, DBC fee, network fee, rent if an account is created and the complete venue/instruction summary.
- Simulate the exact transaction immediately before the wallet prompt; compare the signed and confirmed message with the reviewed message.
- Test buy, partial sell and full sell on Devnet, plus failed slippage, expired blockhash, insufficient balance, missing ATA, duplicate submit, wallet rejection, RPC timeout and uncertain submission.

After graduation, the DBC swap path must be rejected. A separate DAMM v2 pool lookup, quote, swap, fee and migrated-position verification is required. Jupiter Swap API v2 may be used only as an optional route for the same verified WELP mint when a fresh executable quote is returned and all route instructions pass review. No route means no trade; never present a stale quote or assume every migrated token is routable.

The trade UI must remain disabled until both the venue adapter and real device wallet approval flow pass. A price display or working Buy/Sell tab is not evidence of an executable order.

## Bundle-only deployment policy

The Vercel project must have Git automatic deployments disabled for all branches through `git.deploymentEnabled: false` in `vercel.json`. The Ignored Build Step remains a second defence, not the primary control. Do not treat a successful Vercel status check as proof of a Production deployment.

- All Git-triggered Vercel Preview and Production deployments are disabled by the repository Ignored Build Step.
- The ignore command exits 0 regardless of changed files or missing Git SHAs, so code commits do not exhaust the deployment quota.
- GitHub Actions continues to perform a clean install, lint, typecheck, tests, dependency audit, secret scan and Next.js build.
- A source merge does not authorize deployment. Manual deployment requires an explicitly approved release, verified quota and one controlled production build.
- Never create a Vercel deployment to test whether quota has reset.

## On-chain verification gates

- PoolConfig accounts must be owned by the Meteora DBC program and match the pinned SDK's account discriminator and full decoded profile.
- Verify quote mint, decimals, supply, authority settings, migration option, migration fee, quote threshold, fee scheduler, activation type, quote collection and pool-creation fee independently.
- The actual Mainnet Blitz and Titan configs must be read back independently. An empty config constant is not evidence of initialization.
- For every newly supported Blitz supply/decimal/anti-sniper selection, verify a separate immutable profile. A changed selection must not reuse an incompatible config.
- Before Mainnet token creation can be enabled, separately audit its transaction path, prove mint/freeze authorities are revoked, and inspect pool state after confirmation.
- Before fee claims can be enabled, verify live DBC fee metrics and enforce the recorded creator/partner authority. Claims during DBC curve trading are independent of graduation; after migration, DAMM v2 fees require a separate LP-position/escrow claim path.
- Before migration or liquidity-lock claims can be enabled, inspect the actual DAMM v2 position and escrow accounts, LP amounts, owner and lock/unlock conditions. A DBC migration flag alone is not proof of a permanent lock.

## Interrupted Stage 1 run recovery (historical Devnet certification)

The following controls preserve the already completed Stage 1 Devnet evidence archive; they are not Mainnet transaction instructions:

- A Devnet rerun validates a configured `DEVNET_DBC_CONFIG` address before use. If blank, the runner scans recent confirmed transactions for the persistent Devnet signer and accepts only an account owned by the Meteora DBC program with the PoolConfig discriminator.
- Candidate Devnet configs are decoded and checked against the expected fee claimer, WSOL quote mint, DAMM v2 migration option, fee scheduler, disabled dynamic-fee initialized byte, 0.01 SOL creation fee, the matching SDK-derived tier quote-reserve threshold and QuoteToken fee collection. A candidate that cannot be decoded or fails validation causes a fail-closed stop.
- Before pool creation, the Devnet runner checks confirmed payer transactions and derived pool PDAs to reuse an existing matching pool. Ambiguous or incomplete evidence stops the rerun rather than creating a duplicate.
- The completed historical archive contains both Blitz and Titan Devnet test-pool lifecycle receipts, including pool creation/first buy, follow-up buy/sell, creator/partner fee claims and read API checks. The archive remains labelled Devnet test evidence and must never be represented as Mainnet activity.
- Recreate Blitz and Titan Devnet PoolConfigs using the updated 99% opening schedule, creator-selected 1%–5% ending cap, 1–5 minute linear/exponential decay and `enableFirstSwapWithMinFee`. Verify the first buy receives the minimum-fee exception only in the atomic `createPoolWithFirstBuy` transaction; verify subsequent buys and sells use the 99% decay schedule. Archived receipts from the previous config do not satisfy this updated gate.
- The Devnet workflow preserves remote branches and does not mark failed or partial runs as passed.

## Mainnet dual-tier promotion (Blitz / Titan)

The current Mainnet source supports the separate partner-owned PoolConfig initializer only. Blitz and Titan must be initialized and decoded independently. The source profile targets are 18/35 SOL initial/graduation FDV for Blitz and 28/85 SOL for Titan; the quote-reserve thresholds remain 14.617236932 SOL and 30.995538807 SOL respectively. Blitz supply is creator-selected up to one billion; Titan remains fixed at one billion. Each changed supply, decimal or anti-sniper selection is a distinct immutable configuration.

The historical Devnet proof does not authorize Mainnet token creation, pool creation, swaps, claims or migration. Those actions remain gated until their own transaction paths and on-chain postconditions are independently tested and reviewed.

## Production promotion gates

- CI and source security checks must pass at the exact reviewed commit.
- Production Helius/Pinata secrets must be present in the intended environment without being exposed to the client.
- The Vercel daily deployment quota must permit a production deployment; do not work around plan limits or ask the operator to upgrade just to test a route.
- `welpup.fun` must serve the reviewed commit SHA. Confirm `/api/status`, the same-origin Mainnet RPC route, RPC genesis hash, partner-filtered PoolConfig lookup and simulation before requesting wallet approval.
- If the deployed SHA is behind the reviewed source, or the Mainnet RPC route returns HTML/404, stop. Do not initialize a config or ask the wallet to sign.
- Preserve the previous known-good Production deployment as rollback target.

## Audit scope note

Application and integration checks do not constitute an independent audit of Meteora's deployed on-chain programs, a formal penetration test or a guarantee of protocol behavior. Unknown chain state must remain labelled unknown until decoded and verified.
