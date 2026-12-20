# Mainnet DBC fee-claim release

**Current state: DISABLED on Mainnet.**  
**Readiness tooling: passed a read-only Mainnet run on 20 December 2026.**  
**Wallet claim flow: implemented on feat/mainnet-dbc-fee-claims; not yet merged, CI-certified, device-tested or enabled.**  
**Claims submitted by WELP: no.**

## Scope

WELP has three distinct Meteora DBC fee-claim instruction paths:

- Partner pool-creation fee claim. The configured pool-creation fee is separate from DBC trading fees and the existing SDK helper treats it as claimable independently of graduation.
- Partner DBC trading-fee claim. Only the wallet matching the on-chain PoolConfig fee claimer may claim it, and only while the pool remains on the DBC curve.
- Creator DBC trading-fee claim. Only the wallet recorded as the on-chain pool creator may claim it, and only while the pool remains on the DBC curve.

After graduation, DBC trading-fee claims are not the DAMM v2 LP-fee claim path. Meteora also exposes distinct post-migration partner/creator surplus-withdrawal and migration-fee-withdrawal instructions; these are separate from trading-fee claims and are not implemented or enabled by this release. DAMM v2 position/escrow fee claims require their own integration and verification.

## Current code boundary

- `MAINNET_DBC_FEE_CLAIMS_ENABLED` is hard-coded to `false`.
- The existing Devnet claim helper remains Devnet-only.
- The feature branch adds a separate Mainnet quote-first creator/partner/partner-creation claim flow and a dedicated RPC endpoint. The Mainnet feature flag remains false, so no Mainnet claim can be submitted by this branch.
- Mainnet withdrawal requires a Wallet Standard `signTransaction` capability. Sign-and-send-only wallets are deliberately rejected so WELP can inspect the signed bytes and verify the exact transaction before broadcast.
- The Rewards page adds a claim review panel on the feature branch. Mainnet claim actions remain hidden while the release flag is false.
- `/api/status` and `/api/meteora-dbc/status` expose `mainnetDbcFeeClaimsEnabled: false`.
- Existing Devnet claim flows and Devnet certification evidence remain separate.
- The feature branch does not change Mainnet buy/sell settings or DAMM v2 migration settings. The three DBC claim paths remain independently gated until CI, real-wallet tests and production release approval pass.

## Read-only readiness check

Run from a trusted environment with the existing `HELIUS_API_KEY` configured:

```powershell
npm run launchpad:mainnet:claims-check
```

Or, after this branch is merged, use the manual GitHub Actions workflow:

`.github/workflows/mainnet-fee-claims-check.yml`

The checker:

1. Requires a Mainnet Helius endpoint and verifies the Mainnet genesis hash.
2. Reads the complete, verified WELP Mainnet pool directory.
3. Requires both immutable shared partner BLITZ/TITAN configs and checks each pool against the live DBC program, mint, config, creator, partner fee-claimer and WSOL quote mint.
4. Reads accrued creator and partner QuoteToken fee metrics.
5. Builds the pinned Meteora SDK partner, creator and pool-creation claim instructions for eligible positive balances.
6. Simulates each exact instruction and reports network fee, rent and payer funding gap using the transaction-cost quote module.
7. Skips DBC trading-fee claims for migrated pools. It does not infer DAMM v2 LP-fee claimability.

**The checker has no keypair, wallet signer or broadcast path.** It does not call a transaction submission RPC method. A successful simulation means only that the prepared instruction passed the RPC simulation and accounting checks at that slot; it is not a claim, receipt, audit or authorization to submit.

## Mainnet release milestone — all items required

Do not change the feature flag or enable Mainnet claim buttons until every remaining item below has been reviewed and recorded.

- [x] Review the pinned Meteora DBC SDK claim builders, program ID, instruction discriminators and standard-pool claim account layouts against Meteora's published DBC instruction reference.
- [x] Run the read-only readiness workflow on Mainnet. Run #2, GitHub Actions 50581203979, completed successfully on 20 December 2026. One verified Blitz pool was inspected; all three candidate claim instructions simulated; there were zero blocked simulations, zero partial-directory errors and no signatures or submissions.
- The one pool returned in that run used the same address for its creator and WELP partner fee-claimer. This proves the three SDK claim builders can simulate for that pool, but it does **not** prove the separate-address creator/partner permission boundary on Mainnet.
- [x] Add a dedicated Mainnet fee-claim RPC policy, separate from the buy/sell and creator-launch proxies. It rebuilds the expected Meteora SDK instruction from live Mainnet state and rejects any additional or altered instruction.
- [x] Add quote-first Rewards UX with claim amount, source slot, network fee, rent, destination wallet, refunds, net debit/funding gap and quote expiry.
- [x] Keep DBC trading-fee claims unavailable after graduation. Partner/creator surplus and migration-fee withdrawals, plus DAMM v2 LP-position/escrow claims, remain distinct and outside this DBC trading-fee implementation.
- [ ] Pass the full GitHub CI suite, lint, TypeScript typecheck, Next build and new fee-claim regression tests on the feature branch.
- [ ] Review the dedicated RPC policy and the generated transaction layouts with an independent reviewer. Confirm signer and writable flags for the installed SDK version against the live program IDL.
- [ ] Test each eligible claim on a controlled Mainnet pool using compatible wallets that expose `signTransaction`: use a creator wallet that is demonstrably different from the WELP partner fee-claimer for creator-claim authorization, and the exact partner fee-claimer for partner/creation claims. Record the reviewed message, signed transaction, confirmed signature, destination balance delta and post-claim fee metrics.
- [ ] Prove partner pool-creation fee receipts separately from creator/partner trading-fee receipts, including the case of an already-claimed pool-creation fee.
- [ ] Exercise negative cases: wrong creator, wrong partner, wrong pool/config, migrated DBC trading claim, zero balance, altered instruction, expired blockhash, insufficient funds, wallet rejection, RPC timeout and uncertain/duplicate submission.
- [ ] Obtain code review and CI approval, then merge the feature branch.
- [ ] Only after real-wallet tests pass, set the Mainnet claim release flag to true and deploy through the protected production workflow.

## Important accounting distinctions

- The configured gross DBC trading-fee allocation is 40% creator / 40% WELP partner / 20% Meteora.
- The configured pool-creation fee is 0.01 SOL, with a 0.009 SOL WELP partner share and 0.001 SOL Meteora share. Actual claim proceeds must be verified on-chain.
- The read-only checker may report fees accrued, a claim transaction simulated, or a simulation blocked. It never means funds have been collected.
- Mainnet fee claims are independent of Mainnet DBC buy/sell availability. Enabling one feature must not enable another.
- Meteora's separate `partnerWithdrawSurplus`, `creatorWithdrawSurplus`, `partnerWithdrawMigrationFee` and `creatorWithdrawMigrationFee` paths are not included here. A later graduation-rewards milestone must separately decode eligibility, authority, amount, simulation and wallet receipts for them.

