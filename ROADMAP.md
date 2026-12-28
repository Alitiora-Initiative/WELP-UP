# WELP UP — Launchpad Roadmap

WELP UP is focused on the Meteora Dynamic Bonding Curve launchpad. This roadmap describes the current codebase and the remaining work for the same product.

## Current production release — 28 December 2026

- [x] Deploy the prior fee-ledger release to Production at SHA `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5` through protected workflow [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006).
- [x] Enable WELP platform pool-creation-fee claims across verified pools for the configured platform wallet only; keep the 0.009 SOL WELP share distinct from Meteora's 0.001 SOL share.
- [x] Keep the deployed Production partner-fee state explicitly recorded as pilot-only until the reviewed partner-claim expansion is merged and deployed.
- [x] Verify `/api/status` returns the deployed SHA and feature-specific Mainnet flags; verify `/api/pools` recovers to `operational` with complete pagination/config discovery and no scan errors after an earlier explicit Helius-rate-limit fail-closed response.
- [ ] Continue independent standalone Mainnet buy, partial-sell and full-sell receipts plus broader wallet/device and failure-recovery checks.
- [ ] Complete funded Mainnet DAMM v2 migration and independently verify resulting pool, positions, escrow ownership/balances and lock conditions before any WELP-managed migration or position-fee claims are enabled.

## Mainnet market-data integration — 19 December 2026

- [x] Add server-side Jupiter Price API v3, DEX Screener token-pairs and GeckoTerminal pool/OHLCV context to verified WELP token details.
- [x] Keep aggregator data read-only and separate from on-chain DBC state; cache external reads and show provider provenance/failures.
- [ ] Validate and configure Stryke's exact Solana OHLCV API contract before connecting it.
- [ ] Complete independent claim receipts for each DBC claim type with the authorised creator/partner wallets, plus negative cases and post-claim reconciliation. The review branch now includes all three DBC claim types, event verification and fresh-read protection; Production enablement remains subject to PR review and the protected release.
- [ ] Complete funded DAMM v2 Mainnet migration and independently verify the resulting pool, both position NFTs, escrow ownership/balances and lock/unlock conditions. Only then consider LP claims and a separate graduated-pool swap route.

## Delivered: launchpad read model

- [x] Pin the application to an explicit Solana cluster and keep Devnet/Mainnet PoolConfig values separate.
- [x] Connect through Solana Kit and Wallet Standard using the active cluster.
- [x] Read and validate the configured Meteora DBC PoolConfig.
- [x] Discover real DBC VirtualPool accounts across verified Blitz/Titan configs and matching creator-owned WELP configs.
- [x] Decode reserves, Q64.64 spot price, fee accumulators and migration state.
- [x] Build token detail history from parsed transactions and pool-vault balance deltas.
- [x] Display empty trade history honestly when no parsed swap exists.
- [x] Prepare creator token metadata and publish image/JSON to IPFS through Pinata.
- [x] Build the Devnet-only browser wallet path for per-selection PoolConfig creation, DBC pool creation, buys/sells and eligible DBC fee claims.
- [x] Read creator, partner and protocol fee telemetry.
- [x] Read connected-wallet SOL and DBC token holdings.
- [x] Show service configuration and release status.

## Current release boundary

The application is pinned to Solana Mainnet. Creator-owned PoolConfig setup and atomic DBC pool-plus-first-buy are enabled behind live quotes, simulation, wallet-message checks, explicit wallet approval and on-chain read-back. **Current creator launch constraints:** the anti-sniper schedule starts at 99% and its selected ending-fee cap is 1%–5%; every launch still requires a positive creator-selected initial-buy SOL amount in the atomic `createPoolWithFirstBuy` transaction. A pool-only/no-buy launch is not supported. A real Trust Wallet Mainnet creator launch and bundled first buy were confirmed on 18 December 2026 (signature `2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE`); the wallet receipt shows +133.996229 WLP received for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`. Mainnet DBC buys/sells are enabled in `/trade` only for verified, non-graduated WELP pools; standalone follow-up buy/sell receipts still need a controlled real-device test. The reviewed fee-claim branch enables original-creator DBC claims, partner DBC trading-fee claims for the configured WELP fee-claimer across fully verified non-migrated pools, and separate WELP pool-creation claims for that wallet. Partner expansion is not live until the protected Production release. DAMM v2 migration/LP claims and graduated-pool swaps remain separate gated Mainnet features. The shared partner Blitz and Titan PoolConfigs are finalized and locked against reinitialization.

## Verified on Devnet — operator-only evidence

- [x] Verify Blitz and Titan one-billion-token / six-decimal PoolConfigs field-by-field against the Meteora SDK.
- [x] Complete the Blitz funded test lifecycle: atomic first buy, follow-up buy, sell, partner/creator fee claims, live pool/detail/candles APIs and migration transaction construction without submission.
- [x] Preserve the Devnet certification record and keep its assets labelled as test-only.
- [x] Complete the Titan-only funded Devnet lifecycle: create/recover Titan pool, buy, sell, creator/partner claims, and both-tier APIs/candles. Reuse the passed Blitz evidence; do not repeat Blitz transactions.
- [ ] Verify other creator-selected Blitz supply and supported-decimal combinations with matching immutable PoolConfigs.
- [x] Recheck both existing Devnet pools against live on-chain config, pool ownership, quote reserve and graduation progress; run non-empty Meteora DAMM v2 migration builder checks without creating configs/pools or submitting transactions.
- [x] Submit the funded Blitz DAMM v2 migration on Devnet after its existing pool reached the reserve threshold; read back the resulting DAMM v2 pool and both positions, and verify permanent-lock fields with zero unlocked and zero vested liquidity (workflow #50061480027).
- [ ] Run the same funded migration and position/escrow verification for Titan on Devnet; do not infer Titan's result from Blitz.

The archive records the Blitz and Titan Devnet launch/trade/fee-claim lifecycles, plus a completed funded Blitz-to-DAMM v2 migration. The migration produced an on-chain DAMM v2 pool with two positions whose permanent-lock fields were read back; unlocked and vested liquidity were both zero. This closes the Devnet migration proof for the tested Blitz pool only. Mainnet DBC buy/sell signing and original-creator DBC fee claims are enabled for verified eligible pools. General partner fee claims, WELP-managed Mainnet DAMM v2 migration/LP-lock read-back and graduated-pool trading remain separate open release gates.

## Interface polish and accessibility

- [x] Align the mobile drawer and React interaction breakpoint at 980px.
- [x] Make the closed drawer inert and hidden from assistive technology; trap focus, lock background scrolling, close with Escape and restore focus on close.
- [x] Deploy the responsive drawer and keyboard-focus behavior in protected Production workflow #29.
- [x] Correct the final navigation cascade so hover glow applies to the text label only; the navigation row and icon remain neutral.
- [x] Add page-specific title, description and canonical metadata to the core public routes.
- [x] Give the Trade market search an accessible name and type=`search`.
- [x] Add regression coverage for the final navigation cascade, route metadata and Trade search.
- [x] Merge PR #133 into `main` at `b61673d979255d5e2179344be0b247e1ee4f9bda` after CI run `50006654807` passed.
- [x] Publish the CSS/SEO/search refinements in protected Production workflow #30 and verify source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7` on `welpup.fun`.

The responsive drawer and final text-only navigation hover correction are in Production. The served stylesheet confirms the label-only lime glow; route-specific metadata and the Trade search accessibility update are also deployed.

## Added: WELP trading terminal interface

- [x] Add a dedicated `/trade` route using the same terminal shell as the launchpad.
- [x] Populate the market only from the verified WELP `/api/pools` feed; do not accept arbitrary mint addresses as listings.
- [x] Provide searchable launch rows, Buy/Sell controls, an amount input, wallet status and a live order panel scoped to eligible verified pools.
- [x] Show real parsed candles and recent on-chain swaps from the selected WELP token-detail API, with a truthful empty state when no trades exist.
- [x] Link each token detail page and wallet holding into the trade desk.
- [x] Keep Git-triggered Vercel builds disabled while the bundle is developed and reviewed through GitHub.
- [x] Implement quote-first Mainnet DBC buys/sells with the pinned Meteora SDK, live pool/config checks, bounded and rate-limited same-origin RPC requests, minimum-output display, quote expiry and full transaction-cost disclosure.
- [x] Enable pre-graduation Mainnet DBC swaps only for verified non-graduated WELP pools, with exact-message simulation, explicit wallet approval, confirmation checks and post-trade balance reconciliation.
- [ ] Complete separate real-device Mainnet receipts for a standalone follow-up buy and independent partial and full sells; do not infer these from the creator's bundled first buy.
- [ ] Build and separately certify DAMM v2 swap handling for graduated pools.
- [ ] Evaluate Jupiter Swap API v2 as a route fallback only for a verified WELP mint when a real executable route is returned. Do not assume every graduated token has a Jupiter route.
- [x] Show the connected wallet's sellable token balance and disclose the quote's minimum output, slippage, network fee, account rent, payer balance and funding gap.
- [ ] Add wallet-specific transaction history and a dedicated recoverable pending-transaction status for interrupted or uncertain submissions.
- [ ] Complete broader real-device verification: test Trust Wallet rejection, timeout and uncertain-submission recovery, then repeat the relevant signing/trade path with at least one other supported mobile wallet. The 18 December Trust Wallet creator-launch plus atomic first-buy receipt verifies only that recorded path.
- [ ] Build and separately certify DAMM v2 swap handling for graduated pools.
- [ ] Evaluate Jupiter Swap API v2 as an optional route only for a verified WELP mint when a fresh executable route is returned. Do not assume every graduated token has a Jupiter route.

The `/trade` page is live for verified, non-graduated WELP DBC pools. It prepares quote-first Meteora SDK transactions, simulates the exact transaction, displays minimum output and transaction costs, requests explicit wallet approval, checks confirmation and reconciles the wallet's token/SOL balance. Graduated pools are rejected by the DBC path and require a separately audited DAMM v2 route. Standalone Mainnet follow-up buy/sell receipts and the broader wallet/device matrix remain open.

## Remaining Mainnet transaction evidence

1. Record a controlled standalone Mainnet DBC buy receipt and reconcile the actual token balance delta against the quoted minimum output.
2. Record separate partial-sell and full-sell receipts, checking token decrease and SOL received against the reviewed quote.
3. Test wallet rejection, delayed approval, timeout and uncertain submission; inspect the exact signature before any retry.
4. Repeat the relevant mobile signing/trading checks with at least one other supported wallet before claiming broad mobile-wallet compatibility.
5. Keep creator claims, general partner claims, DAMM v2 migration/positions and graduated-pool swaps as separate transaction paths with their own evidence gates.

## Later: production readiness

- Keep the two finalized partner receipt addresses and fee-claimer identity under live RPC verification; do not initialize either shared config again.
- Repeat transaction simulations and lifecycle tests against the exact Mainnet configuration.
- Validate mobile wallet handoff, transaction review and recovery from interrupted signing.
- Confirm RPC rate limits, provider failures, stale data handling and service alerts.
- Publish release evidence and update user-facing limits before enabling or widening any additional transaction action.

## Latest Devnet migration result — 17 December 2026

- [x] Blitz Devnet migration submitted and confirmed in workflow [#50061480027](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027).
- [x] Resulting DAMM v2 pool `FLYnwzaCB6cJfxYQC33sbNKvQ35ddndXT59hBGKckZEz` and two position accounts were read back; permanent-lock fields were observed, with zero unlocked and zero vested liquidity.
- [ ] Titan funded migration remains untested.
- [x] Mainnet DBC buys/sells are enabled for verified, non-graduated WELP pools; original-creator DBC fee claims are enabled for verified, non-migrated WELP pools.
- [x] General WELP partner DBC claims now use the reviewed global feature flag, but only the exact configured WELP fee-claimer can claim fully verified, non-migrated WELP pools. The old one-pool pilot is disabled in this source branch; Production release is pending.
- [ ] WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) for the full evidence boundary.
- [ ] A separate graduated-pool DAMM v2 swap route requires its own quote, simulation, wallet approval and transaction receipts.


---

## Owner-maintained implementation backlog and session rules — 22 December 2026

> **Status: backlog only.** Recording these items does not authorise implementation, on-chain transactions, feature-flag changes, deployments, or pull requests. Work on one selected task per session. Keep feature flags disabled until the required Devnet evidence and owner-approved small Mainnet receipt exist.

### Master session and security rules

1. Do ONE task per session. Read the relevant files before editing and list them first.
2. Never handle private keys or seed phrases. The server never signs. Every transaction is built with the pinned SDK, simulated, shown to the user with its cost, then approved in their wallet.
3. Server relays accept only the exact instruction shape for that action. Reject extra instructions, extra signers, unknown programs and wrong accounts. Never add a generic RPC passthrough.
4. Follow the patterns in `lib/server/mainnet-dbc-trade-rpc-policy.ts` and `mainnet-dbc-fee-claim-policy.ts`.
5. Do not invent SDK methods. Check the installed type definitions.
6. New features ship with their flag set to false. Only the owner flips a flag, after Devnet proof and one small Mainnet receipt.
7. Write tests for success and rejection cases. Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`. Do not weaken or delete a test to make it pass.
8. End with: files changed, test output, what is NOT verified, and manual steps for the owner.

### Task 1 — Stop bad configs taking the directory offline

In `lib/server/launchpad-config.ts`, a third party's PoolConfig that names WELP as fee claimer and leftover receiver, but fails validation, currently sets `discoveryComplete=false`.

- Change discovery so invalid creator candidates are logged and excluded.
- `discoveryComplete=false` only for RPC reads or pagination failures.
- An RPC failure while re-reading a candidate must still count as incomplete.
- Keep Admin able to see rejected candidates.
- Add a test with one valid and one hostile config.
- Cache discovery briefly so each trade simulation does not rescan the program.
- Always re-read the selected pool and config live before transaction preparation/signing.

### Task 2 — Harden before adding money features

- Require a wallet-signed, expiring, single-use message for `/api/upload-metadata`.
- Use a shared rate-limit store or Vercel Firewall rules on upload and RPC routes.
- Add Content-Security-Policy, `frame-ancestors 'none'`, `nosniff` and Referrer-Policy.
- Test wallet connection and Pinata upload afterwards.
- Pin all GitHub Actions to full commit SHAs.
- Fix the failing test in `tests/mainnet-release-scope.test.mjs` by correcting the outreach document to match the real release state.

### Task 3 — General partner trading-fee claims — source implementation complete

- [x] Extend the partner DBC trading-fee path to every fully discovered, verified and non-migrated WELP pool; the only permitted receiver/authority is `PARTNER_FEE_CLAIMER`.
- [x] Use the pinned SDK's `claimPartnerTradingFee` builder and rebuild the exact instruction server-side.
- [x] Re-read current accrued partner fees on-chain and cap the signed claim amount at the live balance.
- [x] Require the configured partner wallet's non-broadcast signing capability and explicit approval; the server never signs.
- [x] Verify a single matching Meteora claim event, its pool/type/amount, the destination and the fee-payer balance reconciliation before reporting a confirmed receipt.
- [x] Disable the obsolete one-pool pilot after enabling the global role-specific partner flag.
- [x] Add uncached post-claim refresh and hide all fee values/claim actions when the complete live pool/config feed is unavailable.
- [x] Label lifetime-derived claimed trading fees as estimates because cumulative fee splits can differ from per-swap rounded amounts.
- [ ] Test independent real Mainnet partner-claim receipts on a controlled eligible pool; do not re-run a claim merely for testing if no live accrued balance exists.
- [ ] Partner DBC claims remain blocked after migration. DAMM v2 position-fee claims require a separate position-NFT/escrow integration.
- [ ] Assess `partnerWithdrawSurplus`, `creatorWithdrawSurplus` and `withdrawLeftover` as separate, separately flagged actions.

### Task 4 — DBC to DAMM v2 migration

- Add a Migrate action, shown only when a verified pool's quote reserve has reached its threshold and it is not yet migrated.
- Use the SDK's `migrateToDammV2` and any prerequisite instructions it requires.
- The connected wallet pays. Show the full cost.
- Handle two users migrating at once: re-read state before signing and after any error.
- Position NFT keypairs generated by the SDK may sign locally in the browser and must never be stored or sent.
- After confirmation read back the DAMM v2 pool, both position accounts, owners, and locked, unlocked and vested liquidity. Display only what was read.
- Test both Blitz and Titan on Devnet first.

### Task 5 — DAMM v2 position fee claims

- Using `cp-amm-sdk`, find the connected wallet's positions with `getPositionsByUser`.
- Filter to verified WELP migrated pools, and claim with `claimPositionFee` or `claimPositionFee2`.
- Ownership is proven by the position NFT, not by a stored creator address.
- Claiming must never remove liquidity: reject any instruction other than the claim and required token account setup or cleanup.

### Task 6 — Trading after graduation

- For migrated pools, quote and swap on the verified DAMM v2 pool with `cp-amm-sdk` (`getQuote2`, `swap2`).
- Show minimum output, slippage, price impact and fees.
- Derive or read the DAMM pool address from the migration; never accept one from the client unchecked.
- Add its own strict relay policy.
- Jupiter routing is a later, optional task.

### Task 7 — Release

- For each feature: Devnet receipt, then owner-approved small Mainnet receipt, then flag on.
- Update `/api/status`, `/api/meteora-dbc/status`, safety pages and README so they state exactly what is live.
- Some status fields are hardcoded false: derive them from the flags.

### Owner decision — how pools migrate

Meteora's published keeper rule for SOL pools is a 10 SOL threshold. Blitz (14.617 SOL) and Titan (30.996 SOL) do not match it.

| Option | Effect | Trade-off |
|---|---|---|
| Your own Migrate button (Task 4) | Keeps current economics | Someone must click and pay |
| Meteora Manual Migrator (`migrator.meteora.ag`) | Works without new code | Manual, outside your app |
| New 10 SOL configs | Matches the keeper rule | Changes valuations; needs new configs, and code must still recognise old pools |
| Ask Meteora about its conditional rule | Might cover current pools | Unconfirmed for SOL |

**Owner preference:** Task 4, with the Manual Migrator as the backup. Do not change Blitz/Titan economics or replace their existing configurations without a separate explicit owner decision.

### Before real volume

Get an independent review of the relay policies, claim paths and migration code. AI-written tests can share the AI's blind spots.

### Execution rule

This roadmap section is the literal owner backlog, not an implementation request. When the owner says “add this to your TODO list,” preserve the supplied item in Memory and this repository backlog. Do not silently convert a TODO into code changes, a commit implementing features, a PR, a wallet action, an on-chain config change or a deployment. When asked to implement, work on only the explicitly selected task and follow the session rules above.
