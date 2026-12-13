# Production readiness

**Updated:** 13 December 2026. This is an evidence checklist, not a statement that all products are production-ready.

## Web application

- The browser app provides live market discovery, deterministic signals, public wallet/portfolio data and a wallet-signed Jupiter swap interface.
- Manual Jupiter order creation fails closed if Webacy cannot clear the token or the server-owned referral account/rate is missing or invalid.
- The manual buy amount has no WELP per-buy upper cap; raw u64, wallet balance, 0.003 SOL reserve, quote liquidity, screening, slippage, wallet match and 2.5% price impact checks remain.
- The AI analyst is read-only and has no signing or order tools.
- Vercel production deployment and runtime provider configuration must be checked independently from CI.

## Market scoring

The current branch uses the versioned `welp-market-quality-v2` 0–100 weighted heuristic. Candidates need at least 80 and no hard blockers to be Eligible. Watch and Blocked are distinct states; unavailable inputs stay explicit and missing trade counts do not add positive score points.

## Meteora Launch Studio

- Main production code: PoolConfig verification and on-chain DBC pool discovery.
- Not production-enabled: create pool, first buy, DBC swaps, fee claims and DAMM v2 migration.
- Experimental SDK work is kept separate until dependency and Devnet gates pass.

## PumpPortal legacy launch

The PumpPortal flow is a separate legacy Pump.fun integration, not a Meteora DBC provider. Its provider-specific validation, metadata pipeline and transaction flow must be tested independently.

## AI and autonomous execution

The market analyst is read-only. No unattended execution, copy trading, delegated signing or bot process is enabled as a production feature.

## Vault and treasury

Anchor source and tests do not prove a deployed/audited production program. No deposits, automated swaps or WELP treasury claims should be enabled until executable program IDs, source/binary hashes, authority model, independent audit, account validation and withdrawal/revocation recovery are verified.

## Fees

The proposed 0.50% WELP protocol fee and 60/40 14-day epoch distribution are not active treasury revenue. A Jupiter referral fee is separate; the order route must verify the exact referral account and returned fee.

## Deployment checklist

- [ ] Node dependency security audit contains no unresolved blocking production findings.
- [ ] All CI jobs pass at the exact merge commit.
- [ ] Preview deployment builds and route checks pass.
- [ ] Wallet chain, browser RPC, server RPC and provider config agree.
- [ ] Missing-secret/provider-error behavior remains explicit and no fake fallback data is served.
- [ ] Production environment variables are reviewed in Vercel without exposing secret values.
- [ ] Promote the merged main commit and verify the exact SHA behind welpup.fun.
- [ ] Record deployment, rollback target and any gated capabilities.
