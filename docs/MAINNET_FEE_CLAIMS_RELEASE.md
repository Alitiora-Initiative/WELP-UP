# Mainnet DBC fee-claim release

**Current state: general Mainnet claims DISABLED; one-wallet/one-pool pilot enabled in code.**  
**Pilot wallet: the recorded Trust Wallet address, verified as both creator and partner fee-claimer for the pilot pool.**  
**Pilot scope: mint HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj / pool Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ only.**  
**Readiness evidence: Mainnet read-only run #2 simulated all three claim types successfully on this pool.**  
**Wallet claim flow: present on the feature branch; CI passed on 20 December 2026, but it is not yet merged, production-deployed or approved by a real Trust Wallet signature.**  
**Claims submitted by WELP: no.**

## Scope

WELP has three distinct Meteora DBC fee-claim instruction paths:

- Partner pool-creation fee claim. The configured pool-creation fee is separate from DBC trading fees and the existing SDK helper treats it as claimable independently of graduation.
- Partner DBC trading-fee claim. Only the wallet matching the on-chain PoolConfig fee claimer may claim it, and only while the pool remains on the DBC curve.
- Creator DBC trading-fee claim. Only the wallet recorded as the on-chain pool creator may claim it, and only while the pool remains on the DBC curve.

After graduation, DBC trading-fee claims are not the DAMM v2 LP-fee claim path. Meteora also exposes distinct post-migration partner/creator surplus-withdrawal and migration-fee-withdrawal instructions; these are separate from trading-fee claims and are not implemented or enabled by this release. DAMM v2 position/escrow fee claims require their own integration and verification.

## Current code boundary

- `MAINNET_DBC_FEE_CLAIMS_ENABLED` remains hard-coded to `false` for the general release.
- A separate, explicit pilot allowlist permits only the recorded Trust Wallet signer, the single verified pool and its exact mint listed above. The browser, fee-claim builder and server-side RPC policy independently enforce that pool+mint+signer triple.
- The existing Devnet claim helper remains Devnet-only.
- The feature branch adds a separate Mainnet quote-first creator/partner/partner-creation claim flow and a dedicated RPC endpoint. The global Mainnet feature flag remains false; only the exact pilot pool+wallet pair may prepare and submit after fresh simulation and explicit Trust Wallet approval.
- Mainnet withdrawal requires a Wallet Standard `signTransaction` capability. Trust Wallet's adapter exposes both `signTransaction` and `signAndSendTransaction`; the claim flow explicitly uses the non-broadcast signing method so WELP can inspect the signed bytes and verify the exact transaction before relay. Sign-and-send-only wallets are rejected for fee claims.
- The Rewards page and token detail page show claim controls only for the allowlisted pilot wallet/pool pair. Other Mainnet launches remain read-only.
- `/api/status` and `/api/meteora-dbc/status` keep `mainnetDbcFeeClaimsEnabled: false` and separately report `mainnetDbcFeeClaimsPilotEnabled: true`.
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
- [x] Confirm that the exact pilot pool has the same on-chain creator and WELP partner fee-claimer: `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`. The workflow reported the same wallet authority for the creator trading, partner trading and partner pool-creation instructions. The separate-address test is not required for this single-wallet pilot; other creator/partner combinations are out of scope and remain blocked.
- [x] Add a dedicated Mainnet fee-claim RPC policy, separate from the buy/sell and creator-launch proxies. It rebuilds the expected Meteora SDK instruction from live Mainnet state and rejects any additional or altered instruction.
- [x] Add quote-first Rewards UX with claim amount, source slot, network fee, rent, destination wallet, refunds, net debit/funding gap and quote expiry.
- [x] Keep DBC trading-fee claims unavailable after graduation. Partner/creator surplus and migration-fee withdrawals, plus DAMM v2 LP-position/escrow claims, remain distinct and outside this DBC trading-fee implementation.
- [x] Pass the full GitHub CI suite, lint, TypeScript typecheck, Next build and new fee-claim regression tests on the feature branch. Latest successful run: GitHub Actions 50594472983 on code head a2b163c61aef789b82b9f42bdcfc71ba5995cf5c (both Secret Scanning and Meteora DBC launchpad checks passed).
- [ ] Review the dedicated RPC policy and the generated transaction layouts with an independent reviewer. Confirm signer and writable flags for the installed SDK version against the live program IDL.
- [ ] Complete the first real Trust Wallet `signTransaction` approval for each pilot claim type. Record the reviewed message, signed transaction, confirmed signature, destination balance delta and post-claim fee metrics. No transaction may be submitted until the user approves it in Trust Wallet.
- [ ] Prove partner pool-creation fee receipts separately from creator/partner trading-fee receipts, including the case of an already-claimed pool-creation fee.
- [ ] Exercise negative cases: wrong creator, wrong partner, wrong pool/config, migrated DBC trading claim, zero balance, altered instruction, expired blockhash, insufficient funds, wallet rejection, RPC timeout and uncertain/duplicate submission.
- [ ] Obtain code review and CI approval, then merge the feature branch.
- [ ] After the Trust Wallet pilot receipts and post-claim metrics are verified, decide separately whether to expand to other creator/partner wallets. Do not set the global Mainnet claim release flag to true as a side effect of this one-wallet pilot.

## Important accounting distinctions

- The configured gross DBC trading-fee allocation is 40% creator / 40% WELP partner / 20% Meteora.
- The configured pool-creation fee is 0.01 SOL, with a 0.009 SOL WELP partner share and 0.001 SOL Meteora share. Actual claim proceeds must be verified on-chain.
- The read-only checker may report fees accrued, a claim transaction simulated, or a simulation blocked. It never means funds have been collected.
- Mainnet fee claims are independent of Mainnet DBC buy/sell availability. Enabling one feature must not enable another.
- Meteora's separate `partnerWithdrawSurplus`, `creatorWithdrawSurplus`, `partnerWithdrawMigrationFee` and `creatorWithdrawMigrationFee` paths are not included here. A later graduation-rewards milestone must separately decode eligibility, authority, amount, simulation and wallet receipts for them.

