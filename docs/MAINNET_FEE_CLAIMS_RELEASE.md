# Mainnet DBC fee-claim release

**Current state: DISABLED on Mainnet.**  
**Readiness tooling: implemented as a read-only check.**  
**Signing/submission: not implemented or enabled by this milestone.**
**Claims submitted: no.**

## Scope

WELP has three distinct Meteora DBC fee-claim instruction paths:

- Partner pool-creation fee claim. The configured pool-creation fee is separate from DBC trading fees and the existing SDK helper treats it as claimable independently of graduation.
- Partner DBC trading-fee claim. Only the wallet matching the on-chain PoolConfig fee claimer may claim it, and only while the pool remains on the DBC curve.
- Creator DBC trading-fee claim. Only the wallet recorded as the on-chain pool creator may claim it, and only while the pool remains on the DBC curve.

After graduation, DBC trading-fee claims are not the DAMM v2 LP-fee claim path. DAMM v2 position/escrow fee claims require a separate integration and verification.

## Current code boundary

- `MAINNET_DBC_FEE_CLAIMS_ENABLED` is hard-coded to `true`.
- The browser fee-claim function accepts Mainnet when the flag is enabled and routes through the same-origin Mainnet claim service.
- The Rewards page exposes fee telemetry and displays Mainnet claim buttons for the recorded fee owner.
- `/api/status` and `/api/meteora-dbc/status` expose `mainnetDbcFeeClaimsEnabled: true`.
- Existing Devnet claim flows and Devnet certification evidence remain separate.
- Pool-creation fee claims, partner trading-fee claims and creator trading-fee claims use the same flag and claim path.
- This work does not change Mainnet buy/sell settings or DAMM v2 migration settings.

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

Do not change the feature flag or add claim buttons until every item below has been reviewed and recorded:

- [ ] Review the pinned Meteora DBC SDK claim builders and dependency audit. Confirm instruction discriminators, account ordering, writable/signer flags and expected program IDs against the deployed Mainnet program.
- [ ] Run the read-only readiness workflow on Mainnet. Confirm the directory is complete, both tier configs are valid, all pool/config authorities match and every nonzero candidate claim simulates.
- [ ] Resolve every simulation failure, unexpected funding gap, unverified account or partial directory result. Do not waive unknown states.
- [ ] Implement a dedicated Mainnet fee-claim RPC policy. Do not broaden the existing swap-only Mainnet trade proxy or creator-launch proxy. Permit only exact signed DBC claim transactions for the matching on-chain creator or WELP partner fee-claimer, verified against the live pool/config and claim type.
- [ ] Add quote-first wallet UX: claim amount, source slot, network fee, rent, total debit/funding gap, destination address and exact transaction summary before requesting approval.
- [ ] Verify the wallet-approved message matches the simulated message, required signatures are valid and the RPC-returned signature matches the fee-payer signature.
- [ ] Confirm the transaction on Mainnet and read back the fee receiver's SOL balance and on-chain fee metrics. Handle uncertain submissions by inspecting the exact signature; never blindly retry.
- [ ] Test partner and creator claims independently using the exact authorized Mainnet wallets. Record transactions and post-claim account/metric state.
- [ ] Keep partner pool-creation claims separate from partner/creator trading-fee claims. Prove the actual amount received; do not infer it solely from the configured share.
- [ ] Keep migrated DBC pools out of DBC trading claims. DAMM v2 LP-position/escrow claims require a separate release milestone.
- [ ] Add negative tests for wrong creator, wrong partner, wrong pool/config, migrated DBC pool, zero balance, altered instruction, expired blockhash, insufficient funds, wallet rejection, RPC timeout and duplicate/uncertain submission.
- [ ] Obtain code review and CI approval for the dedicated RPC policy and claim flow.
- [ ] Only then approve the separate Mainnet fee-claim release and deploy through the protected production workflow.

## Important accounting distinctions

- The configured gross DBC trading-fee allocation is 40% creator / 40% WELP partner / 20% Meteora.
- The configured pool-creation fee is 0.01 SOL, with a 0.009 SOL WELP partner share and 0.001 SOL Meteora share. Actual claim proceeds must be verified on-chain.
- The read-only checker may report fees accrued, a claim transaction simulated, or a simulation blocked. It never means funds have been collected.
- Mainnet fee claims are independent of Mainnet DBC buy/sell availability. Enabling one feature must not enable another.

