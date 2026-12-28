# WELP UP — Mainnet DBC fee claims and accounting

**Reviewed source baseline before this branch:** `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5`  
**Last verified Production workflow:** [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006) — successful  
**Last verified Production deployment:** `dpl_FLXuVDPzkLtX8qrRZ4SUDkRJ1Cy5` — READY, alias `welpup.fun`  
**Fee-claim correction branch:** `fix/mainnet-fee-claims-accounting` — pending review and protected Production release.  
**Important:** The changes described below are source-branch changes. They are not live on `welpup.fun` until merged and deployed by the protected workflow.

## 1. Claim types are separate

WELP exposes three Mainnet DBC claim actions. They must not be combined into a single generic claim permission.

| Claim type | What it pays | Who may claim | Source-branch status |
|---|---|---|---|
| Original-creator DBC trading fees | Creator's accrued DBC swap-fee allocation | Original creator stored in the verified on-chain pool | Enabled for fully discovered, verified and non-migrated WELP pools |
| WELP partner DBC trading fees | WELP partner's accrued DBC swap-fee allocation | Exact configured `PARTNER_FEE_CLAIMER` wallet | Enabled for fully discovered, verified and non-migrated WELP pools |
| WELP pool-creation fee allocation | WELP's share of the configured DBC pool-creation fee | Exact configured `PARTNER_FEE_CLAIMER` wallet | Enabled across verified WELP pools; manual and wallet-approved |

The obsolete single-pool partner-trading pilot is disabled in this source branch. The global partner DBC trading-fee flag and the separate platform pool-creation-fee flag are both explicitly checked; neither grants permission to a creator wallet or any arbitrary caller.

The last verified Production deployment still reports the previous restricted partner-trading pilot. Do not treat the expanded partner scope as live until the deployment smoke test observes the new flags at the exact release SHA.

## 2. DBC fee and pool-creation economics

The verified WELP PoolConfig uses a 0.01 SOL pool-creation fee:

| Recipient | Share | Amount |
|---|---:|---:|
| WELP platform fee-claimer | 90% | 0.009 SOL |
| Meteora protocol | 10% | 0.001 SOL |
| Total | 100% | 0.01 SOL |

The WELP 0.009 SOL pool-creation allocation is not creator trading revenue. It is claimable by the configured platform wallet only after the on-chain pool/config state and claim flag are re-read.

For DBC trading fees, the standard WELP profile allocates 20% to the Meteora protocol, 40% to the original creator and 40% to WELP partner. The actual current claimable creator and partner balances are read from the live PoolState fee metrics. The claim instruction's quote amount is bounded by that live amount.

## 3. Claim eligibility and transaction boundary

Before preparing a claim, WELP must verify all of the following:

- Mainnet genesis and the exact pinned DBC program.
- Complete Helius pool pagination and complete WELP PoolConfig discovery. Partial discovery means no claim buttons and no fee totals.
- Pool account owner, discriminator, mint, config association and migration state.
- Live PoolConfig fee-claimer, leftover receiver, WSOL quote mint, fee mode, token type and decimals.
- Creator authority equals the original on-chain pool creator, or partner authority equals the configured WELP platform fee-claimer.
- The current accrued fee is positive and the quoted maximum does not exceed it.
- The transaction is rebuilt with the pinned Meteora SDK and compared against the exact signed message by the dedicated claim relay.
- No unexpected instruction, signer, program, account or writable privilege is admitted.

DBC creator and partner trading-fee claims are not routed through the DBC instruction after migration. DAMM v2 position/escrow claims are an independent integration and are not implied by a DBC claim flag.

The server never signs. Every claim is quoted, simulated, shown with destination and fees, and signed by the authorised wallet. The dedicated Mainnet fee-claim RPC policy rebuilds the exact SDK message and rejects every instruction/account deviation. An ambiguous submission is never retried until its exact signature has been inspected.

## 4. Receipt verification

A successful RPC signature alone is not presented as a completed WELP fee payment.

The client now checks the final confirmed transaction and requires exactly one matching inner event emitted by the Meteora DBC program:

- Creator claim event: correct pool and quote amount.
- Partner trading claim event: correct pool and quote amount.
- Partner pool-creation claim event: correct pool, partner and fee receiver.

The decoded event amount must match the gross SOL credit reconciled against the fee-payer balance change, network fee and any newly-created canonical receiver-token-account rent. The temporary WSOL claim account is expected to close in the same transaction. Missing, duplicate, wrong-pool, wrong-type or mismatched events cause WELP to report that the receipt could not be verified and explicitly tell the user not to retry blindly.

The claim transaction supplied by the project operator on 28 December 2026 is a concrete creator-claim example: signature `4BH3s286RRs6vWGjLCpa6VRk5cvWhFzB56mpnFPwRnEQuoLW7oCHknuLU2aYD9xVdg7G9VJSszRNLGVP56Gyzhwi`, pool `Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ`, and quote payout 24,202 lamports (0.000024202 SOL). The receipt showed a 5,000-lamport network fee and a net fee-payer increase of 19,202 lamports. This is one supplied receipt, not a substitute for testing every wallet and claim type.

## 5. Fee ledger accounting — estimates versus confirmed claims

The dashboard now distinguishes live balances from lifetime estimates:

- **Current creator/partner accrued fees:** read from the current on-chain PoolState fee fields. These are the claimable DBC balances before migration.
- **Lifetime trading-fee allocation:** calculated from cumulative DBC trading-fee metrics and the decoded PoolConfig split.
- **Estimated trading fees claimed:** lifetime aggregate allocation minus current accrued balance. This is an estimate, not a historical transaction ledger. Meteora splits and rounds per swap, so the aggregate calculation can differ from the sum of individual creator/partner accruals and claim events by a few lamports.
- **Pool-creation claim status:** read from the on-chain pool creation-fee claim bit; this is a specific protocol state, not a calculation from lifetime trading metrics.

WELP does not describe an aggregate difference as an event-by-event confirmed claim total. The current accrued account balance and actual confirmed transaction receipt remain separate fields.

## 6. Freshness and fail-closed display rules

The ordinary public pool feed uses a short shared cache to avoid repeatedly scanning Mainnet for every visitor. That cache is not suitable for post-claim reconciliation.

- `/api/pools?fresh=1` bypasses shared CDN caching and returns `Cache-Control: no-store`.
- After a confirmed claim, Rewards forces a fresh feed request.
- Manual Rewards refresh also requests a fresh feed.
- All fee totals, pool fee rows and claim buttons are hidden unless the latest feed is operational and both pool pagination and config discovery are complete.
- If RPC is unavailable, rate-limited or incomplete, WELP keeps the claim actions unavailable rather than presenting an old balance as current or converting the failure into zero.

## 7. API status contract

The status API reports the capabilities independently:

- `mainnetDbcCreatorFeeClaimsEnabled`: original creator DBC claims.
- `mainnetDbcPartnerCreationFeeClaimsEnabled`: platform pool-creation allocations.
- `mainnetDbcFeeClaimsEnabled` and `mainnetDbcPartnerFeeClaimsEnabled`: global WELP partner DBC trading-fee claims. In this branch `MAINNET_DBC_FEE_CLAIMS_ENABLED=true` and `MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED=false`.
- `mainnetDbcFeeClaimsPilotEnabled`: obsolete one-pool pilot; false in the new source branch.
- `mainnetDammV2PositionFeeClaimsEnabled`: false until the separate DAMM v2 implementation and evidence gate are complete.

The protected Production smoke check requires the three supported DBC claim types to be enabled and the obsolete pilot to be disabled. It also keeps DAMM v2 position claims disabled. This prevents a successful deployment from silently serving the old single-pool partner restriction.

## 8. Read-only claim readiness check (Mainnet)

Run from a trusted environment with the existing server-side `HELIUS_API_KEY` configured:

```powershell
npm run launchpad:mainnet:claims-check
```

The script checks Mainnet genesis, complete pool discovery, current pool/config state, fee metrics, SDK-built claim instructions and simulation/cost readiness. It has no wallet signer or transaction broadcast path. It remains read-only even when all supported DBC claim flags are enabled. A passing simulation is not a claim receipt or permission to submit a transaction.

## 9. Explicitly outside this DBC release

The following remain separate and disabled:

- WELP-managed Mainnet DBC-to-DAMM v2 migration submission.
- DAMM v2 position-fee claims (must prove position-NFT ownership and exact position/escrow account authority).
- Graduated-pool swaps.
- `partnerWithdrawSurplus`, `creatorWithdrawSurplus` and `withdrawLeftover`; each requires its own analysis, flag, instruction allowlist and tests.

Do not claim DAMM v2 fees are available merely because the DBC PoolConfig selects DAMM v2 or has a 50/50 permanent-lock allocation target.

## 10. Release checklist

- [x] Creator DBC claim path is isolated to the original pool creator.
- [x] Platform pool-creation claim path is isolated to the configured partner wallet.
- [x] Partner trading-fee claim path is isolated to the configured partner wallet.
- [x] Pool/config discovery must be complete before fee claims are prepared.
- [x] Claim transactions are built with the pinned Meteora SDK and checked against the exact wallet-signed message.
- [x] Confirmed DBC claim events and wallet SOL changes are reconciled before a claim receipt is shown as verified.
- [x] Aggregate lifetime-derived claimed amounts are labelled estimates, not confirmed event totals.
- [x] Post-claim and manual Rewards refreshes bypass the shared pool-feed cache.
- [ ] Run lint, TypeScript, all tests, production build and npm audit on this branch.
- [ ] Merge only after CI and code review pass.
- [ ] Run the protected Production workflow from the merged `main` commit and verify the exact release SHA and all expected Mainnet claim flags.
- [ ] Complete independent test receipts for each claim type and authorised wallet on a controlled pool; do not replay a claim solely for testing.
- [ ] Implement and separately verify DAMM v2 position-fee claims before describing post-graduation LP rewards as available.

Claims submitted during this release verification: none.

No Mainnet transaction, wallet signature, claim, migration or deployment was performed as part of this source-branch change.
