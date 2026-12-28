# WELP UP — Production Status and Verification Record

**Checked:** 28 December 2026  
**Production:** https://welpup.fun  
**Repository source:** `main`  
**Release SHA:** `9478c4be55c9ee56755af94e4074e3c600b67df1`

## Release identity

The protected Production workflow [#52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840) completed successfully with conclusion `success`. Its deployment job, “Sync server secrets and deploy welpup.fun”, also completed successfully.

Vercel deployment `dpl_Y4ZHuiwwGrEoic19zdWigtp7A22z` reached `READY`, targets Production and has the `welpup.fun` alias. Its Git metadata points to `main` and exact source SHA `9478c4be55c9ee56755af94e4074e3c600b67df1`.

## Live endpoint observations

| Endpoint | Observed result | Interpretation |
|---|---|---|
| `/api/status` | HTTP 200 | Reports Mainnet and release SHA `9478c4be55c9ee56755af94e4074e3c600b67df1`, plus feature-specific flags. |
| `/api/pools` | HTTP 200 at final check | `state=operational`, one verified pool, complete cursor pagination, complete config discovery, empty `scanErrors`. |
| `/api/pools` earlier retry | HTTP 503 | Helius RPC rate limit caused a temporary unavailable/incomplete state; the endpoint failed closed. A later retry recovered. |

A successful endpoint check is a timestamped observation, not a guarantee of uninterrupted provider availability. A 503/incomplete scan must never be interpreted as zero pools or as a safe basis for fee totals or claims.

## Feature status matrix

| Feature | Production state | Scope and evidence boundary |
|---|---|---|
| Mainnet cluster | **Active** | `mainnetClusterActive=true`. |
| DBC buys | **Enabled** | Verified, non-graduated WELP pools only; fresh quote, exact simulation and wallet approval. |
| DBC sells | **Enabled** | Same verified, non-graduated DBC boundary; graduated pools rejected. |
| Creator launches | **Enabled in code** | Creator-owned config plus atomic pool/positive first-buy path. One Trust Wallet receipt exists; broader wallet/device/failure recovery is not certified. |
| Creator DBC fee claims | **Enabled** | Original on-chain creator of a completely discovered, verified, non-migrated WELP pool only. |
| Platform pool-creation-fee claims | **Enabled** | Configured WELP platform fee-claimer only; WELP's 0.009 SOL portion of each eligible 0.01 SOL pool-creation fee; manual wallet-signed claim. |
| General partner DBC trading-fee claims | **Disabled globally** | Exact one-pool admin pilot remains the only exception. This is separate from platform pool-creation-fee claims. |
| WELP-managed Mainnet DAMM v2 migration | **Disabled** | Configured destination exists; WELP submission path is not enabled. Meteora keeper eligibility for custom WELP thresholds is not confirmed. |
| Integrated DAMM v2 position-fee claims | **Disabled** | Requires separate position, escrow and authority verification plus implementation. |
| Graduated-pool swaps | **Disabled** | No WELP DAMM v2/Jupiter execution fallback is enabled. |

### Interpreting status fields

- `mainnetEnabled=false` is a legacy broad switch, not the aggregate state of every individual capability.
- `mainnetDbcBuysEnabled` and `mainnetDbcSellsEnabled` describe the gated DBC trading path.
- `mainnetDbcCreatorFeeClaimsEnabled` describes original-creator DBC claims.
- `mainnetDbcPartnerCreationFeeClaimsEnabled` describes WELP platform pool-creation claims.
- `mainnetDbcFeeClaimsEnabled=false` / `mainnetDbcPartnerFeeClaimsEnabled=false` describe globally disabled general partner DBC trading-fee claims.
- `creatorLaunchesEndToEndVerified=false` reflects that one successful first launch does not complete the broader device, wallet and failure-recovery matrix.

## Verified Mainnet pool fee state

At the final complete `/api/pools` check, one pool was returned:

- Pool: `Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ`
- Mint: `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`
- Creator/partner fee-claimer: `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`
- Configured DBC pool-creation fee: `10000000` lamports = 0.01 SOL
- Creator share: 50% of the post-protocol trading-fee allocation in the verified config.
- `partnerPoolCreationFeeClaimed=false`: the WELP 0.009 SOL pool-creation allocation had not yet been claimed at the time of this check.
- No claim transaction was submitted during this verification.

The 0.009 SOL is an on-chain claim allocation, not a claim already received in the platform wallet. Re-read the live claim flag and inspect the transaction receipt before recording revenue as collected.

## Fee model reminder

**Pool-creation fee:** 0.01 SOL total, configured 0.009 SOL (90%) to the WELP platform fee-claimer and 0.001 SOL (10%) to Meteora.

**DBC trading fees:** the verified standard WELP configuration uses 20% Meteora protocol, 40% original creator and 40% WELP partner of gross DBC trading fees. Creator and partner balances accrue on-chain. General partner DBC trading-fee claims remain pilot-only; creator claims are original-creator-only. Lifetime estimates derived from cumulative fee metrics may differ from actual accumulated balances by a few lamports due to per-swap rounding.

PoolConfig rent, mint/vault/metadata rent, network fees, any separately applicable metadata protocol fee and the creator's initial-buy capital are separate from the 0.01 SOL DBC pool-creation fee.

## Graduation and LP evidence boundary

The Mainnet WELP Blitz and Titan configs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target with zero unlocked and zero vested allocation. That is configuration, not a migrated Mainnet pool or permanent lock.

Meteora's published standard WSOL keeper threshold is 10 SOL, while WELP's SDK-derived quote-reserve thresholds are 14.617236932 SOL (Blitz) and 30.995538807 SOL (Titan). The published standard threshold does not establish automatic keeper eligibility for these custom profiles; other conditional rules have not been independently confirmed. WELP's own Mainnet migration submission and integrated DAMM v2 position-fee claims remain disabled.

A funded Blitz Devnet migration was verified separately with two positions and zero unlocked/vested liquidity. That evidence applies only to the single Devnet test pool.

## What this verification does not prove

- Continuous Helius/RPC availability or rate-limit immunity.
- Standalone real-device Mainnet buy, partial sell and full sell success.
- Every wallet extension, mobile wallet or browser combination.
- Complete wallet rejection, timeout and uncertain-submission recovery.
- Mainnet DAMM v2 migration, position ownership, escrow balances or permanent LP locks.
- Any token's legitimacy, liquidity, future price, resale value or safety.
- An independent audit or guarantee of the Meteora program.

## Follow-up operational checks

1. Recheck `/api/status` and `/api/pools` before any new release or operational claim.
2. On an incomplete pool scan, keep all dependent ledgers, rankings and claim actions unavailable.
3. Have only the configured platform wallet consider the pending 0.009 SOL pool-creation claim, after checking the on-chain claim flag, transaction quote, simulation, destination and wallet request.
4. Keep general partner trading-fee claims, WELP-managed Mainnet migration, integrated DAMM v2 claims and graduated-pool trading gated.
5. Continue controlled standalone trade and multi-wallet recovery tests before describing those paths as broadly certified.

## Source references

- [Protected Production workflow #52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840)
- [Release commit 9478c4be](https://github.com/Alitiora-Initiative/WELP-UP/commit/9478c4be55c9ee56755af94e4074e3c600b67df1)
- [Live status endpoint](https://welpup.fun/api/status)
- [Live verified pool feed](https://welpup.fun/api/pools)
- [Relevant fee-claim implementation](https://github.com/Alitiora-Initiative/WELP-UP/blob/main/src/config/launchpad.ts)
- [Fee-claim release details](./MAINNET_FEE_CLAIMS_RELEASE.md)
- [Release gates](./RELEASE_GATES.md)
