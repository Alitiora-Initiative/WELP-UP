# Mainnet DBC fee claims — current source policy

**Updated:** 28 December 2026  
**Scope:** Mainnet Meteora DBC creator trading fees, WELP partner trading fees and WELP pool-creation allocations.  
**Production baseline before this source update:** SHA `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5`, deployed by protected workflow [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006). The changes documented here require merge and a separate explicitly approved protected Production release.

## Enabled claim categories

All three Mainnet DBC claim types are enabled in this reviewed source. The old one-pool partner-trading pilot has been retired. This does not mean any connected wallet can claim any pool: the claim type, live on-chain role and destination wallet must match.

Source switches: `MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED = true`, `MAINNET_DBC_FEE_CLAIMS_ENABLED = true`, `MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED = true`, and legacy compatibility field `MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED = false`.

| Claim type | On-chain allocation | Wallet allowed to claim | Pool scope |
|---|---|---|---|
| Creator DBC trading fees | The creator's current quote-token fee balance | Original creator stored in that DBC pool | Every verified WELP pool that has not graduated |
| WELP partner DBC trading fees | The partner's current quote-token fee balance | Configured `PARTNER_FEE_CLAIMER` only | Every verified, non-migrated WELP pool |
| WELP pool-creation allocation | 90% of the configured 0.01 SOL pool-creation fee (0.009 SOL) | Configured `PARTNER_FEE_CLAIMER` only | Every verified WELP pool whose partner creation-fee bit is not already set |

The WELP platform pool-creation fee claim is a separate manual action from partner DBC trading-fee claims. The platform pool-creation allocation is distinct from partner DBC trading fees. The 0.001 SOL Meteora protocol portion is not WELP revenue. Creator, partner and platform allocations must never be combined into one wallet permission.

## Transaction path and required checks

Every claim is a manual, wallet-approved transaction. Nothing claims automatically, and the server never receives a wallet secret or signs on behalf of a user.

1. The browser reads the selected pool, config, mint and live accrued quote-fee balance from Mainnet.
2. Mainnet PoolConfig discovery and pool-feed pagination must both be complete. A partial scan, stale snapshot or unavailable RPC is not an acceptable basis for fee totals or claim preparation.
3. The connected wallet must match the live role: original pool creator for creator fees, configured partner fee-claimer for partner trading and pool-creation fees.
4. The pool/config/mint must belong to the verified WELP launch directory. The server independently checks Meteora program ownership, config association, WSOL quote mint, pool type, decimals, fee-claimer, creator and migration state.
5. For trading fees, the requested positive amount cannot exceed the current on-chain accrued balance. For pool creation, the action must be unclaimed and use the configured partner allocation.
6. The pinned Meteora SDK builds the claim transaction. The server independently rebuilds the exact expected instruction and rejects extra instructions, extra signers, unknown programs, wrong accounts, wrong receiver or a changed compiled message.
7. WELP simulates the exact transaction, checks network fee, rent/refunds, expected claim proceeds and the payer's complete before/after lamport balances. Any unexplained debit blocks the wallet prompt.
8. The wallet reviews and signs the transaction. WELP checks the exact signed message, confirms the signature and reads back the transaction receipt and destination balance delta. An uncertain submission is never automatically replayed; inspect its exact signature before considering a retry.

The dedicated policy remains in `lib/server/mainnet-dbc-fee-claim-policy.ts`; the Mainnet RPC boundary remains `app/api/mainnet-fee-claims/rpc/route.ts`. The browser path is `prepareWelpMainnetFeeClaim` followed by `submitWelpMainnetFeeClaim`.

## Graduation boundary

DBC creator and partner trading-fee claims stop through the DBC path after a pool migrates. This release does not enable DAMM v2 LP-position fee claims, position NFTs, escrow withdrawals, manual migration or graduated-pool swaps. Those require separate implementations and independent on-chain position/escrow verification. A configured DAMM v2 destination or 50/50 locked-liquidity allocation is not evidence that a Mainnet position has been created or locked.

## Correct fee accounting

The Rewards page must distinguish live balances and verifiable claim flags from calculated historical estimates.

- **Exact current accrued balances:** `creatorQuoteFeeRaw` and `partnerQuoteFeeRaw` are read from the current DBC PoolState. These are the available on-chain balances for their respective roles at the time of the read.
- **Exact pool-creation claim state:** the partner and protocol creation-fee claim bits are read from the pool account. The configured WELP partner allocation is 0.009 SOL per eligible pool when the configured creation fee is 0.01 SOL.
- **Estimated lifetime creator/partner allocation:** the cumulative DBC trading-fee metric is split using the PoolConfig creator percentage. Meteora applies the creator/partner split per swap, with integer rounding at each swap; splitting the cumulative total later can differ by a few lamports. Label lifetime allocation and inferred settled/claimed values as estimates.
- **No event-level claim ledger:** WELP does not persist an off-chain claim-event database. An inferred lifetime amount minus current accrual is not a verified sum of claim receipts. A confirmed transaction signature and its destination balance delta are the proof of a specific claim.
- **Protocol fee:** the DBC protocol fee is accumulated separately from the trading-fee amount that is split between creator and partner. Do not count protocol fees as partner or creator revenue.

The Rewards page must show monetary values as unavailable (`—`) when the pool/config scan is incomplete or the last snapshot is stale. It must not reuse an old cached pool feed as a live claim decision. The Rewards refresh uses an uncached origin read; claim actions remain hidden until complete Mainnet pool and config discovery returns.

## Status API fields

The status APIs report each category independently:

- `mainnetDbcCreatorFeeClaimsEnabled: true` — original creator role.
- `mainnetDbcFeeClaimsEnabled: true` and `mainnetDbcPartnerFeeClaimsEnabled: true` — configured partner trading-fee role across verified pools.
- `mainnetDbcPartnerCreationFeeClaimsEnabled: true` — configured partner pool-creation allocation.
- `mainnetDbcFeeClaimsPilotEnabled: false` — compatibility field; the old single-pool restriction is retired.
- `mainnetDbcAnyFeeClaimsEnabled: true` — aggregate indicator only; role-specific fields above remain authoritative.
- `mainnetEnabled: false` remains a legacy broad status field and does not disable these individual claim capabilities.

## Read-only readiness check

Run:

```powershell
npm run launchpad:mainnet:claims-check
```

The checker requires enabled Mainnet claim permissions, the Mainnet genesis hash, a complete verified WELP pool/config scan and the configured Helius credential. It rebuilds and simulates eligible SDK claim transactions, but it reports `claimsSubmitted: false` and `signed: false`. It does not request a wallet signature or broadcast a claim.

**Claims submitted during this release verification: none.** No creator, partner-trading or pool-creation claim transaction is submitted as part of the code review or readiness check.

## Regression coverage and release requirements

- [x] Creator, partner trading and partner pool-creation claim permissions are enabled in source with separate wallet-role checks.
- [x] Partner trading claims are no longer restricted to the historical single-pool pilot.
- [x] The dedicated Mainnet claim proxy still rebuilds and validates the exact Meteora SDK instruction and wallet signer.
- [x] Pool/config discovery, live claimable balances and migration state are verified server-side.
- [x] The Rewards page marks stale/incomplete data and hides stale money values and claim actions.
- [x] Lifetime creator/partner settled values are labelled estimates; current accrued balances and pool-creation claim flags remain chain-derived.
- [x] Cost quotes require exact lamport reconciliation; even a one-lamport unexplained debit blocks the wallet prompt.
- [ ] Merge this reviewed source update after CI passes.
- [ ] Publish it only through the protected manual Production workflow after explicit owner approval.
- [ ] Verify deployed `/api/status` flags and the live uncached `/api/pools?fresh=1` feed.
- [ ] Continue independent Mainnet transaction receipts and failure/recovery testing; this code release and its read-only checker do not submit claims.

## References

- [Meteora DBC program fee splitting and per-swap accumulation](https://github.com/MeteoraAg/dynamic-bonding-curve/blob/main/programs/dynamic-bonding-curve/src/state/virtual_pool.rs)
- [Meteora DBC SDK fee metrics and breakdown](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk/blob/main/packages/dynamic-bonding-curve/src/services/state.ts)
- [Protected Production release baseline](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006)
