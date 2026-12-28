# WELP UP launchpad release gates

**Updated:** 28 December 2026. A page, draft, CLI plan or config target is not evidence of a working on-chain protocol transaction.

## Latest verified Production baseline before the fee-claim expansion — 28 December 2026

- Protected workflow [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006) completed successfully for source SHA `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5`.
- Vercel deployment `dpl_FLXuVDPzkLtX8qrRZ4SUDkRJ1Cy5` reached READY and serves `welpup.fun`.
- `/api/status` returned HTTP 200 with Mainnet and separate creator, platform pool-creation and general partner-trading claim flags.
- `/api/pools` returned HTTP 200 at the final check with one verified pool, complete cursor pagination/config discovery and no scan errors. A prior Helius rate-limit response returned 503 and failed closed; a later request recovered.
- The live pool's platform pool-creation claim flag was false at the final read; no claim was sent by this verification.
- This point-in-time Production check predates the fee-claim expansion described below. It does not guarantee continuous RPC availability, broad wallet compatibility, standalone buy/sell receipts or Mainnet DAMM v2 position locks. The expanded source is not live on Production until merged and released through the protected workflow. See [current Production verification](CURRENT_PRODUCTION_STATUS_2026-12-28.md).


## Every change

- Clean npm install, ESLint with zero warnings, TypeScript strict check, full Node test suite and Next.js production build.
- Production dependency audit and secret scanning with no unresolved blocking findings.
- Responsive route and Trust Wallet mobile-handoff checks; update README, roadmap, architecture, limits and integration docs when product scope changes.
- Verify the exact Git commit deployed to Production and record a rollback target.

## Current cluster and release boundary

- Source `main` is pinned to `ACTIVE_CLUSTER = mainnet-beta`.
- Mainnet creator launches are a separate quote-first path from the shared partner-owned PoolConfigs.
- Both shared partner-owned Blitz and Titan PoolConfigs are already finalized from their exact recorded signatures and accounts. The partner Admin page is read-only; neither shared config may be initialized again.
- Creator-owned Mainnet PoolConfig setup and atomic DBC pool creation with a first buy are enabled as two separately quoted and wallet-approved steps. The 18 December 2026 Trust Wallet receipt records +133.996229 WLP received for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj` (transaction `2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE`).
- Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools with live quotes, exact simulation, explicit wallet approval and confirmed balance read-back. The reviewed source branch enables all three DBC claim paths: original-creator trading fees for the original creator of each verified, non-migrated pool; partner trading fees for the configured WELP partner wallet across verified, non-migrated pools; and pool-creation allocations for that configured wallet across verified pools. Each remains manual, role-specific, re-read from live on-chain state, SDK-built, simulated and wallet-approved. The previous one-pool partner-trading pilot is retired in this source branch. Mainnet DAMM v2 migration/LP claims and graduated-pool swaps remain separately gated pending their own release reviews. This source change is not live on `welpup.fun` until merged and published through the protected workflow.
- Historical Devnet lifecycle receipts stay labelled as Devnet test evidence and must not be merged with Mainnet records.

## Historical verification snapshot — 26 December 2026

- **Source baseline before this documentation refresh:** `0f4bfc4cf4077532cdd36828e168a5a9d90c9bb2`. Post-merge CI for PR #202 ([run 51970543577](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51970543577)) completed successfully, including the Meteora DBC launchpad checks and Secret Scanning.
- **Deployed Production:** Vercel reports `welpup.fun` READY at deployment `dpl_9bntfUMKzyb1cBiZYSe2swmfM1P7`, source SHA `898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a`. This is older than the merged Git source. Do not treat source merges as deployed until the protected manual Production workflow publishes the approved commit and `/api/status` confirms its exact `releaseSha`.
- **Production API observations:** `/api/health`, `/api/status` and `/api/pools` returned HTTP 200 on 26 December. The pool feed was operational with one verified pool, complete Helius cursor pagination, no scan errors and no truncated result. Vercel reported no runtime errors in the preceding 24 hours.
- **Enabled:** creator-owned Mainnet launches with quote/simulation/wallet approval/read-back; Mainnet DBC buys and sells only for verified, non-graduated WELP pools; original-creator DBC fee claims only for eligible verified, non-migrated pools.
- **Historical 26 December snapshot:** general WELP partner DBC trading-fee claims were limited to the exact single-pool Admin pilot at that time. That limit is retired in the reviewed 28 December source branch.
- **Still gated:** WELP-managed DAMM v2 migration submission, integrated DAMM v2 position-fee/LP claims and graduated-pool swaps. PoolConfig destination and allocation settings are not proof of a migrated Mainnet position or escrow lock.
- **Wallet evidence gap:** the 18 December Trust Wallet creator-launch/atomic-first-buy receipt records +133.996229 WLP. It does not prove standalone follow-up buys/sells, rejection/timeout recovery or every wallet/device combination.
- **Keeper boundary:** Meteora's published standard WSOL 10 SOL keeper threshold does not establish automatic migration for WELP's custom Blitz/Titan thresholds. Additional conditional eligibility remains unverified; do not promise automatic migration.

## RPC and configuration

- Server RPC uses HTTPS and targets Mainnet. Helius credentials remain server-only; never expose them through `NEXT_PUBLIC_` variables or browser bundles.
- The creator-launch proxy must require the existing server-side Helius Mainnet credential and fail closed with HTTP 503 when it is missing; it must not silently use the public Mainnet fallback.
- The creator Helius proxy must never receive unsigned creator transaction bytes. Its only write method is the fully signed, instruction-validated `sendTransaction` request described below; the wallet always performs the signing operation.
- The browser uses the same-origin `/api/mainnet-config/rpc` route for the partner admin flow, not the public browser RPC endpoint.
- The proxy must require a valid same-origin `Origin`, bounded JSON bodies, an explicit JSON-RPC method allowlist and a request rate limit.
- A Vercel Firewall rule must match only `POST /api/creator-launch/rpc`, using a fixed window of 120 requests per source IP per 60 seconds and deny excess requests. This is per-IP burst control, not authentication or protection against distributed multi-IP abuse.
- The partner Admin RPC relay remains limited to its exact partner wallet and Meteora DBC read/transaction allowlist. The public read model verifies the two immutable receipt addresses and discovers creator-owned configs/pools through Helius `getProgramAccountsV2` with a 1,000-account page size, carrying `paginationKey` until the RPC returns null. It rejects invalid page payloads and repeated cursors; the ordinary Solana public RPC is not a fallback for this Helius-only pagination method.
- Transaction simulation and broadcast must accept only the exact SDK-built transaction shape: fixed compute-unit limit followed by exactly one Meteora DBC `create_config2` instruction; exact partner payer/fee-claimer/leftover receiver; WSOL quote mint; expected System Program, event-authority PDA and DBC program accounts; only partner and ephemeral config signers; valid signatures before broadcast; preflight enabled; no priority-fee or extra instructions.
- The partner Admin endpoint must reject pool initialization, swaps, fee claims, migrations, arbitrary CPI and any unrelated instruction.
- The creator-launch proxy permits bounded reads and simulation plus exactly one narrowly validated write: `sendTransaction` carrying a fully signed legacy transaction. It must reject `sendRawTransaction`, `requestAirdrop`, account writes and every other RPC method. Before forwarding, verify the transaction's canonical base64 bytes, all required signatures, confirmed preflight, `skipPreflight: false`, `maxRetries: 3`, creator fee payer and exact SDK instruction shape. Simulation and broadcast must share the same validation for creator `create_config2` or the exact eight-instruction atomic SPL pool initialization plus first buy. Validate WELP fee-claimer, WSOL mint, DBC pool/vault PDAs, Metaplex metadata PDA, creator ATAs, optional referral sentinel, wrapped-SOL transfer amount, WSOL sync/close instructions and exact instruction order. Validate compiled transaction-wide signer and writable-account sets, not decompiled per-instruction flags, because Solana merges account privileges across instructions before signing.
- The browser must obtain the complete signed transaction from the connected wallet, compare its message to the reviewed message, verify all required signatures locally, send those signed bytes through the same-origin Helius proxy and compare the returned RPC signature with the fee-payer signature in the transaction. The server must not sign, alter or automatically replay the transaction. On an uncertain RPC response, inspect that exact signature before any retry.
- Creator confirmation must use bounded HTTP `getSignatureStatuses` polling and blockhash-expiry checks through the same-origin RPC; it must not depend on a WebSocket subscription or retry a transaction whose outcome is uncertain.
- A deployment smoke check must call `getGenesisHash` through the same-origin proxy and match the official Solana Mainnet genesis hash. A 404 HTML response is a hard stop, not a successful RPC response.

## Mainnet PoolConfig preparation

- The partner fee-claimer wallet must exactly match `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr` and use `solana:mainnet`.
- Before prompting the partner wallet, check for an exact existing partner-owned PoolConfig, build from the pinned Meteora SDK, simulate, quote its exact rent and `getFeeForMessage` fee, read wallet balance and show any funding gap. For creator launches, search verified WELP creator-owned configs, independently re-read candidates on-chain and reuse only an exact immutable match. If none matches, simulate the creator config message and the atomic pool-plus-first-buy message separately, enumerate every newly funded account, fetch current rent by actual account size, reconcile pre/post payer balances against network fee, WELP launch fee, first-buy capital and refunds, and display the full debit before any wallet request.
- The ephemeral config-account keypair may exist in browser memory only. The partner wallet is the payer, fee claimer and leftover receiver.
- The user must inspect the transaction in Trust Wallet and explicitly approve it. WELP must verify the resulting signature and decode the created config. An uncertain submission must not be retried until the signature is inspected.
- The separate 0.01 SOL per-pool creation fee is not charged during PoolConfig initialization.

## Tier profile invariants

- Blitz: initial FDV target 18 SOL; graduation FDV target 35 SOL; creator-selected positive whole-token supply up to 1,000,000,000; 6–9 base decimals; current quote-reserve threshold 14.617236932 SOL.
- Titan: initial FDV target 28 SOL; graduation FDV target 85 SOL; fixed 1,000,000,000 whole tokens; 6–9 base decimals; current quote-reserve threshold 30.995538807 SOL.
- DBC quote-reserve thresholds are not FDV targets. Never use the archived 35 SOL quote-reserve threshold as the current Blitz or Titan threshold.
- Anti-sniper starts at 99%, uses a creator-selected 1–5 minute timestamp schedule, and allows linear or exponential decay. The actual SDK-derived ending fee must be at least 1% and never exceed the creator-selected 1%–5% cap.
- Every creator launch requires a positive creator-selected initial-buy SOL amount, quoted and bundled atomically with pool creation through `createPoolWithFirstBuy`; pool-only/no-buy launches are not supported.
- The DBC config encodes a 50% creator / 50% partner allocation of the post-protocol trading-fee share. With Meteora's 20% protocol share, the documented gross split is 40% creator / 40% partner / 20% protocol.
- The 0.01 SOL pool-creation fee is split 0.009 SOL partner / 0.001 SOL Meteora.
- The intended post-migration DAMM v2 LP allocation is 50% partner-locked / 50% creator-locked. This remains a target until real position and escrow accounts prove the deposited amounts and unlock conditions.

## WELP trading terminal release gates

The `/trade` page uses the verified WELP `/api/pools` directory and must not list arbitrary mint addresses or historical Devnet-only assets. Mainnet DBC buy/sell signing is enabled in code only for verified, non-graduated WELP pools, with a fresh quote, exact-message simulation, wallet approval, confirmation and post-trade read-back. The 18 December 2026 Trust receipt verifies the atomic creator launch plus first buy; it does not replace separate standalone buy and sell receipts.

Before declaring the DBC trading path fully production-certified:
- Verify the WELP PoolConfig and VirtualPool owner, config association, base mint, quote mint, decimals, vaults, fee scheduler and active non-migrated state.
- Build the exact quote and swap transaction using the pinned Meteora DBC SDK; check amount-in bounds and minimum output.
- Display source slot, quote age, minimum output, slippage, price impact, DBC fee, network fee, rent if an account is created and the complete venue/instruction summary.
- Simulate the exact transaction immediately before the wallet prompt; compare the signed and confirmed message with the reviewed message.
- Test buy, partial sell and full sell on Devnet, plus failed slippage, expired blockhash, insufficient balance, missing ATA, duplicate submit, wallet rejection, RPC timeout and uncertain submission.

After graduation, the DBC swap path must be rejected. A separate DAMM v2 pool lookup, quote, swap, fee and migrated-position verification is required. Jupiter Swap API v2 may be used only as an optional route for the same verified WELP mint when a fresh executable quote is returned and all route instructions pass review. The Jupiter Price API v3 integration added for market context is read-only and must never be mistaken for a swap quote. No route means no trade; never present a stale quote or assume every migrated token is routable.

The DBC Buy/Sell controls may only be shown for verified, non-graduated WELP pools and must remain disabled when the pool state, quote, simulation or wallet capability cannot be verified. Aggregator market prices are informational only and never authorize a trade. A price display or working Buy/Sell tab is not evidence of an executable order.

## Bundle-only deployment policy

The Vercel project must have Git automatic deployments disabled for all branches through `git.deploymentEnabled: false` in `vercel.json`. The Ignored Build Step remains a second defence, not the primary control. Do not treat a successful Vercel status check as proof of a Production deployment.

- All Git-triggered Vercel Preview and Production deployments are disabled by the repository Ignored Build Step.
- The ignore command exits 0 regardless of changed files or missing Git SHAs, so code commits do not exhaust the deployment quota.
- GitHub Actions continues to perform a clean install, lint, typecheck, tests, dependency audit, secret scan and Next.js build.
- A source merge does not authorize deployment. Manual deployment requires an explicitly approved release, verified quota and one controlled production build.
- Never create a Vercel deployment to test whether quota has reset.

## Mainnet DBC-to-DAMM v2 migration: keeper, manual route and LP positions

Treat these as separate states:

1. **On-chain destination:** the verified WELP Blitz and Titan DBC PoolConfigs select DAMM v2. Their decoded LP distribution config is 50% partner permanently locked and 50% creator permanently locked, with 0% unlocked and 0% vesting allocation. This is an immutable configuration target; it is not proof that a DAMM v2 pool, position NFT or escrow account exists.
2. **Meteora automatic keeper:** the current [Meteora DBC Developer Guide](https://docs.meteora.ag/developer-guides/dbc) says the Mainnet keeper migrates completed pools with enough quote liquidity and publishes an exact **10 SOL** threshold for standard WSOL quote pools. WELP Blitz uses **14.617236932 SOL** and Titan **30.995538807 SOL**, so neither matches that published WSOL threshold row. Meteora also documents additional conditional rules for certain quote assets; WELP does not currently verify those extra conditions for each pool. Therefore automatic keeper migration is **not established** for WELP's custom WSOL profiles and must not be promised or labelled guaranteed.
3. **WELP-managed manual migration:** the WELP application does not currently submit a Mainnet DAMM v2 migration transaction. Its legacy `mainnetMigrationEnabled=false` / `dammV2MigrationEnabled=false` fields describe this WELP-managed transaction path only; they do not disable the on-chain DAMM v2 destination in the PoolConfig or override Meteora's keeper. Meteora's [Manual Migrator](https://migrator.meteora.ag/) supports Mainnet and Devnet as an external path; using it still requires independent pool readiness, transaction review, wallet approval and confirmation.
4. **Post-migration LP fees and locks:** WELP does not currently expose an integrated DAMM v2 position-fee claim flow. A migrated pool is not enough to prove permanent locking: inspect each position NFT, position account, escrow/owner, LP amounts, permanent-locked amount, unlocked amount and vesting amount. Only report a permanent lock when the live on-chain position/escrow state proves it. Positions can continue earning fees while liquidity is locked; that does not mean WELP's claim interface is already implemented.
5. **Current evidence:** the funded Blitz migration and two-position lock read-back is Devnet-only. The live Mainnet WELP pool feed currently reports no migrated WELP pool, so there are no Mainnet DAMM v2 positions to inspect yet. Preserve the separate Devnet proof and do not use it as Mainnet evidence.

The status APIs expose this policy independently from WELP manual-migration and LP-fee-claim switches. Do not change launch thresholds to 10 SOL merely to match the keeper row: those thresholds are SDK-derived from the selected curve/FDV profile and changing them changes launch economics. Any redesign requires a separate reviewed product decision and new immutable PoolConfigs.

## On-chain verification gates

- PoolConfig accounts must be owned by the Meteora DBC program and match the pinned SDK's account discriminator and full decoded profile.
- Verify quote mint, decimals, supply, authority settings, migration option, migration fee, quote threshold, fee scheduler, activation type, quote collection and pool-creation fee independently.
- The shared partner-owned Mainnet Blitz and Titan PoolConfigs are both recorded as finalized and their Admin setup controls are permanently disabled. Runtime verification must read each exact receipt address, validate Meteora program ownership and decode the full immutable profile against the pinned SDK. If live verification is unavailable, show an unavailable state while leaving setup locked; do not create a replacement account.
- For every newly supported Blitz supply/decimal/anti-sniper selection, verify a separate immutable profile. A changed selection must not reuse an incompatible config.
- For each creator Mainnet launch, simulate and quote the exact transaction, verify the approved message, prove mint/freeze authorities are revoked, and inspect the resulting pool and mint state after confirmation.
- **Creator DBC claims:** enabled for the original on-chain creator of a completely discovered and verified, non-migrated WELP pool. The claim proxy validates pool/config ownership, current fee metrics, positive claimable amount, exact SDK-rebuilt instructions and the connected creator's valid signature. Claims stop when the pool migrates.
- **Partner DBC trading-fee claims:** enabled across verified, non-migrated WELP pools for the exact configured `PARTNER_FEE_CLAIMER`. The server re-reads the current partner balance, rebuilds the exact SDK instruction, validates the complete verified pool/config directory and requires that partner wallet's valid signature.
- **Partner pool-creation-fee claims:** enabled across verified WELP pools for the same configured partner wallet. The pool's on-chain claimed bit is checked; a previously claimed allocation cannot be claimed twice.
- **DAMM v2 LP claims:** remain disabled until the migrated pool, position NFTs, escrow accounts, amounts and lock/unlock conditions are independently verified.
- Before migration or liquidity-lock claims can be enabled, inspect the actual DAMM v2 position and escrow accounts, LP amounts, owner and lock/unlock conditions. A DBC migration flag alone is not proof of a permanent lock.

## Completed revised Devnet lifecycle (historical evidence)

- The operator confirms that the revised Blitz and Titan Devnet lifecycle tests have passed using the 99% opening anti-sniper schedule, a creator-selected 1%–5% ending cap, 1–5 minute linear/exponential decay and Meteora's `enableFirstSwapWithMinFee` exception for the bundled atomic `createPoolWithFirstBuy` first swap.
- Do not schedule another Devnet lifecycle run as a Mainnet blocker. The completed revised run is separate from Mainnet readiness and must remain identified as Devnet evidence only.
- The latest dual-tier archive record at `2026-12-14T15:18:16.516Z` is tied to successful GitHub Actions run `49319651337` on source commit `bcd8147643306463bab684cd64a8cde4bea2cd25`. That run constructed non-empty DAMM v2 migration transactions for both below-threshold pools and passed its full build/API checks. The archive records `migrationBuilder.status = passed` for Blitz and Titan, while both `submitted` flags and top-level `migrationSubmitted` remain `false`. The original run did not persist instruction counts, so they are deliberately `null` rather than inferred. This is builder-only evidence—not an on-chain migration or LP-lock verification.
- The current feature branch adds a separate keypair-gated, read-only Devnet check that reuses only those archived Blitz/Titan PoolConfigs and pools. It verifies live ownership, config association, reserves, graduation progress and the Meteora SDK migration builder for both pools. Its workflow is scoped to the reviewed feature branch and writes only a new evidence object; it cannot initialize configs, create pools, trade, claim fees, simulate or submit migration.
- The live recheck passed in workflow run `50042653844` on 17 December 2026 at 11:30:55 UTC: Blitz reserve `0.007759872 / 14.617236932 SOL` (5 bps) and Titan `0.011933242 / 30.995538807 SOL` (3 bps). Each SDK builder returned 2 instructions including one DBC migration instruction. Both pools were below their graduation thresholds; neither transaction was signed, simulated or submitted. The measured reserve shortfalls are `14.609477060 SOL` (Blitz) and `30.983605565 SOL` (Titan). A real migration and position/escrow lock verification remain open.
- The older Devnet recovery runner and Titan-only workflow are preserved for historical recovery/regression purposes; they are not a pending release task unless a future regression is observed.

## Mainnet dual-tier promotion (Blitz / Titan)

Both shared partner-owned Mainnet PoolConfigs are finalized and permanently closed to reinitialization. Blitz targets 18/35 SOL initial/graduation FDV with a 14.617236932 SOL quote-reserve threshold; Titan targets 28/85 SOL with a 30.995538807 SOL threshold. Blitz creator launch supply remains selectable up to one billion whole tokens; Titan uses one billion. Each creator-specific supply, decimal or anti-sniper selection that differs from an existing immutable config requires a separate creator-owned PoolConfig. These shared partner-owned configs are not universal creator configs.

The creator-owned Mainnet launch path is separately enabled in code and requires live simulation, exact wallet-message checks, explicit approval and on-chain read-back. Historical Devnet receipts do not prove Mainnet execution. A Trust Wallet Mainnet creator launch and atomic first buy were confirmed on 18 December 2026; the wallet receipt records +133.996229 WLP for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`. Mainnet DBC buys/sells are enabled only for verified, non-graduated WELP pools. The reviewed 28 December source enables original-creator claims, partner DBC trading-fee claims for the configured partner wallet across verified pools, and platform pool-creation-fee claims for that wallet. Mainnet DAMM v2 migration/LP claims and graduated-pool swaps remain separately gated pending their own transaction-path reviews.

## Production promotion gates

- CI and source security checks must pass at the exact reviewed commit.
- Production Helius/Pinata secrets must be present in the intended environment without being exposed to the client.
- The Vercel daily deployment quota must permit a production deployment; do not work around plan limits or ask the operator to upgrade just to test a route.
- `welpup.fun` must serve the reviewed commit SHA. Confirm `/api/status`, the same-origin Mainnet RPC route, RPC genesis hash, partner-filtered PoolConfig lookup and simulation before requesting wallet approval.
- If the deployed SHA is behind the reviewed source, or the Mainnet RPC route returns HTML/404, stop. Do not initialize a config or ask the wallet to sign.
- Preserve the previous known-good Production deployment as rollback target.

## Audit scope note

Application and integration checks do not constitute an independent audit of Meteora's deployed on-chain programs, a formal penetration test or a guarantee of protocol behavior. Unknown chain state must remain labelled unknown until decoded and verified.


## Mainnet creator-launch verification

The Mainnet creator path is enabled in code and has one successful real-device Trust Wallet creator-launch plus atomic-first-buy receipt from 18 December 2026 (+133.996229 WLP for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`). It discovers exact creator-owned WELP PoolConfigs, creates a new immutable profile when no exact match exists, simulates and quotes both the config and atomic pool-plus-first-buy transactions, and requests each wallet approval separately. `MAINNET_CREATOR_LAUNCHES_ENABLED = true`; this enables creator launches only, not fee claims or migration.

After release, continue to verify:
- Verify `/api/launchpad/configs/[creator]` against Mainnet: only configs whose fee claimer is WELP and whose leftover receiver is the requested creator are returned; candidate configs are re-read and all immutable fields are compared in the browser.
- Verify `GET /api/pools`, `GET /api/pools/[mint]` and `GET /api/portfolio/[owner]` with a creator-owned Mainnet config and real Mainnet pool. No arbitrary Meteora config or pool may be advertised; the pool creator must equal the verified config's leftover receiver.
- Verify the Admin same-origin RPC proxy on Production with the official Mainnet genesis hash, its allowlisted `getProgramAccounts` call and the strict `create_config2` transaction policy. A 403 method error or policy rejection is a hard stop.
- One positive real-device Trust Wallet Mainnet creator-launch plus atomic-first-buy path was confirmed on 18 December 2026. This does not certify standalone DBC buys/sells or Trust Wallet rejection, timeout, interrupted-approval and uncertain-submission handling. Wallet capability is checked before signing; every transaction is quoted and simulated, the approved message is verified, and the resulting PoolConfig/pool is read back. Test those failure/recovery cases before calling the complete Trust Wallet transaction lifecycle certified. Never retry an uncertain signature.
- Repeat the approved signing path with at least one other supported mobile wallet (Phantom or Solflare) before describing mobile signing as broadly supported.
- `MAINNET_CREATOR_LAUNCHES_ENABLED` is true. One Trust Wallet Mainnet launch plus atomic first buy was confirmed on 18 December 2026; this single device receipt does not certify every supported wallet. Mainnet DBC swaps remain limited to verified, non-graduated WELP pools. Fee claims and DAMM v2 migration still require their own release gates.

## Funded Devnet DAMM v2 migration result — 17 December 2026, 13:15 UTC

The later funded execution workflow [#50061480027](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027) completed successfully for the existing **Blitz Devnet** pool. At execution the quote reserve was **14.617236933 SOL**, one lamport above the **14.617236932 SOL** migration threshold, so the workflow did not need another buy (0 SOL actual buy spend). It submitted the DAMM v2 migration and verified the resulting pool `FLYnwzaCB6cJfxYQC33sbNKvQ35ddndXT59hBGKckZEz`, two position accounts, and their permanent-lock fields; unlocked liquidity and vested liquidity were both zero. [Migration transaction](https://solscan.io/tx/3WGp2HTAhGCPvGmDFsSuJXoUQvr26QmxPy2vWSneK6RoWmQWGZ4QDZGBs62FCGP8snc8G6FnA1h9hdh25uRueff8?cluster=devnet).

This supersedes the earlier builder-only/no-submission result **for the tested Blitz Devnet pool** and closes that specific Devnet migration proof gate. It does not certify Titan migration, Mainnet migration, Mainnet DAMM v2 positions or any general Mainnet LP-lock claim. Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools. Original-creator DBC fee claims are enabled for eligible verified, non-migrated pools; global partner claims remain disabled except for the exact single-pool admin pilot. Graduated DAMM v2 swaps, DAMM v2 migration and LP claims remain independently gated until their own Mainnet venue, position and escrow verification passes.
