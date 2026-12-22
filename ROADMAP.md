# WELP UP — Launchpad Roadmap

WELP UP is focused on the Meteora Dynamic Bonding Curve launchpad. This roadmap describes the current codebase and the remaining work for the same product.

## Mainnet market-data integration — 19 December 2026

- [x] Add server-side Jupiter Price API v3, DEX Screener token-pairs and GeckoTerminal pool/OHLCV context to verified WELP token details.
- [x] Keep aggregator data read-only and separate from on-chain DBC state; cache external reads and show provider provenance/failures.
- [ ] Validate and configure Stryke's exact Solana OHLCV API contract before connecting it.
- [ ] Complete broader creator-fee-claim verification across multiple independent creator wallets/pools, including negative cases, a successful wallet-approved claim receipt and post-claim reconciliation. Keep general partner claims restricted to the exact admin pilot until separately reviewed.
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

The application is pinned to Solana Mainnet. Creator-owned PoolConfig setup and DBC pool creation support an optional first buy: a blank amount uses `createPool`; a creator-selected positive amount uses the atomic `createPoolWithFirstBuy` path. Both are quote-first, simulated, wallet-message checked, explicitly approved and read back on-chain. A real Trust Wallet Mainnet creator launch and bundled first buy were confirmed on 18 December 2026 (signature `2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE`); the wallet receipt shows +133.996229 WLP received for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`. Mainnet DBC buys/sells are enabled in `/trade` only for verified, non-graduated WELP pools; standalone follow-up buy/sell receipts still need a controlled real-device test. Original-creator DBC fee claims are enabled for eligible verified, non-migrated WELP pools. General WELP partner claims remain disabled except for the exact single-pool admin pilot. DAMM v2 migration/LP claims and graduated-pool swaps remain separate gated Mainnet features. The shared partner Blitz and Titan PoolConfigs are finalized and locked against reinitialization.

## Verified on Devnet — operator-only evidence

- [x] Verify Blitz and Titan one-billion-token / six-decimal PoolConfigs field-by-field against the Meteora SDK.
- [x] Complete the Blitz funded test lifecycle: atomic first buy, follow-up buy, sell, partner/creator fee claims, live pool/detail/candles APIs and migration transaction construction without submission.
- [x] Preserve the Devnet certification record and keep its assets labelled as test-only.
- [x] Complete the Titan-only funded Devnet lifecycle: create/recover Titan pool, buy, sell, creator/partner claims, and both-tier APIs/candles. Reuse the passed Blitz evidence; do not repeat Blitz transactions.
- [ ] Verify other creator-selected Blitz supply and supported-decimal combinations with matching immutable PoolConfigs.
- [x] Recheck both existing Devnet pools against live on-chain config, pool ownership, quote reserve and graduation progress; run non-empty Meteora DAMM v2 migration builder checks without creating configs/pools or submitting transactions.
- [x] Submit the funded Blitz DAMM v2 migration on Devnet after its existing pool reached the reserve threshold; read back the resulting DAMM v2 pool and both positions, and verify permanent-lock fields with zero unlocked and zero vested liquidity (workflow #50061480027).
- [ ] Run the same funded migration and position/escrow verification for Titan on Devnet; do not infer Titan's result from Blitz.

The archive records the Blitz and Titan Devnet launch/trade/fee-claim lifecycle, plus a completed funded Blitz-to-DAMM v2 migration. The migration produced an on-chain DAMM v2 pool with two positions whose permanent-lock fields were read back; unlocked and vested liquidity were both zero. This closes the Devnet migration proof for the tested Blitz pool only. Mainnet DBC buy/sell signing is enabled for verified non-graduated pools; Mainnet fee claims, DAMM v2 migration/LP-lock read-back and graduated-pool trading remain separate open release gates.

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
- [x] Provide searchable launch rows, Buy/Sell direction tabs, an amount input, wallet status and an honest disabled order panel.
- [x] Show real parsed candles and recent on-chain swaps from the selected WELP token-detail API, with a truthful empty state when no trades exist.
- [x] Link each token detail page and wallet holding into the trade desk.
- [x] Keep Git-triggered Vercel builds disabled while the bundle is developed and reviewed through GitHub.
- [ ] Add a production quote endpoint with strict pool/config validation, input-size limits, rate limits, stale-quote expiry and exact minimum-output display.
- [ ] Enable pre-graduation Mainnet DBC swap only after exact-message simulation, wallet signing, receipt reconciliation and adversarial tests pass.
- [ ] Build and separately certify DAMM v2 swap handling for graduated pools.
- [ ] Evaluate Jupiter Swap API v2 as a route fallback only for a verified WELP mint when a real executable route is returned. Do not assume every graduated token has a Jupiter route.
- [ ] Add trade history, wallet-owned sellable balance, token-account rent warnings, per-transaction fee disclosure and recoverable pending-transaction status.
- [ ] Run mobile-wallet tests on real iOS and Android devices before enabling order submission.

The current `/trade` page is a staged interface. Buy/Sell tabs are selectable for layout preview but no quote, signing, or transaction submission is available on Mainnet.

## Next: transaction bridge certification

1. Complete the production dependency/security review for the pinned Meteora SDK versions.
2. Build each transaction with the deployed Meteora DBC program and the correct cluster-specific PoolConfig.
3. Decode the exact transaction instructions, payer, mints, amounts, fees, slippage and minimum output before wallet approval.
4. Simulate the exact message against Devnet and reject any failed or ambiguous result.
5. Verify the user's explicit wallet signature and reconcile the resulting signature/account state.
6. Certify create-pool, first-buy, buy, sell and fee-claim paths independently. Do not infer one capability from another.
7. Verify DAMM v2 position/escrow ownership and lock allocations from on-chain accounts after graduation.

## Later: production readiness

- Keep the two finalized partner receipt addresses and fee-claimer identity under live RPC verification; do not initialize either shared config again.
- Repeat transaction simulations and lifecycle tests against the exact Mainnet configuration.
- Validate mobile wallet handoff, transaction review and recovery from interrupted signing.
- Confirm RPC rate limits, provider failures, stale data handling and service alerts.
- Publish release evidence and update all user-facing limits before enabling any action.

## Latest Devnet migration result — 17 December 2026

- [x] Blitz Devnet migration submitted and confirmed in workflow [#50061480027](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027).
- [x] Resulting DAMM v2 pool `FLYnwzaCB6cJfxYQC33sbNKvQ35ddndXT59hBGKckZEz` and two position accounts were read back; permanent-lock fields were observed, with zero unlocked and zero vested liquidity.
- [ ] Titan funded migration remains untested.
- [x] Mainnet DBC buys/sells are enabled for verified, non-graduated WELP pools; original-creator DBC fee claims are enabled for verified, non-migrated WELP pools.
- [x] General WELP partner claims remain restricted to the exact single-pool admin pilot; no broad partner-claim permission is exposed.
- [ ] WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) for the full evidence boundary.
- [ ] A separate graduated-pool DAMM v2 swap route requires its own quote, simulation, wallet approval and transaction receipts.
