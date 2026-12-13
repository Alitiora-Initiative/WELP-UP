# WELP UP roadmap

**Updated:** 13 December 2026  
**Product direction:** one browser-based Solana market research and wallet-signed trading console, with a staged Meteora DBC Launch Studio. This roadmap records current evidence and the next release gates; it does not promise provider listings, returns or protocol deployment.

## Current release — main

- Live Jupiter Tokens API v2 discovery with versioned `welp-market-quality-v2` scoring from 0–100, an 80-point eligibility floor, and separate Watch/Blocked states. Missing buy/sell trade counts do not earn positive score points.
- Manual Jupiter Swap API v2 order preparation and browser-wallet signing path. It remains fail-closed until token screening and the server-owned referral configuration validate.
- User-controlled raw SOL/token amount entry. There is no WELP manual per-buy upper cap; wallet balance, a 0.003 SOL fee reserve, Solana u64, route/liquidity, Webacy, quote and price-impact checks remain.
- Public wallet/portfolio and token research surfaces.
- Read-only on-chain Meteora DBC config and pool discovery in Launch Studio.
- A read-only AI market analyst with no signing or transaction authority.
- PumpPortal/Pump.fun remains a separate legacy user-signed integration.
- Anchor vault/treasury source is not deployed as a production custody or fee-settlement product.

## Phase 1 — production truth and responsive console

- Keep market metrics sourced and timestamped; report stale/unavailable inputs honestly.
- Preserve wallet address/account scoping and exact raw-unit arithmetic.
- Maintain responsive layout across narrow mobile, tablet and desktop breakpoints.
- Keep manual trade controls user-signed, quote-specific and fail-closed.
- Keep program/vault status screens separate from actual live funding and execution capability.
- Keep docs and UI feature claims tied to the main branch, not experimental PRs.

**Acceptance:** lint, strict TypeScript, unit/security tests, production build, dependency audit, Rust checks, secret scan and preview route smoke tests pass.

## Phase 2 — Meteora DBC transaction engineering

Current main status: DBC PoolConfig and pool discovery only. Experimental transaction-builder work is not a production feature.

Required work, in order:
1. Pin the SDK and complete dependency/security review. Do not waive an unresolved critical/high production dependency finding.
2. Independently inspect the intended partner PoolConfig: quote mint, token program, decimals, fixed-supply flag, activation and fee scheduler.
3. Verify fee claimer, creator/partner split, migration quote threshold, DAMM v2 config and LP/position lock behavior on the exact target cluster.
4. Build create-pool and optional atomic first-buy transactions in browser memory with a temporary mint signer that never leaves the browser.
5. Pin metadata/logo to public IPFS through a server endpoint that holds only the storage credential, with MIME, byte-size, image-dimension and URI-length validation.
6. Simulate the exact transaction message before user approval; re-check wallet chain, payer and fresh blockhash; confirm signature and verify created on-chain accounts.
7. Run Devnet lifecycle tests: create, first-buy, additional buy, sell, fee claims, threshold crossing, DAMM v2 migration and resulting position/LP lock verification.
8. Only then consider narrowly scoped wallet-sign enablement after the same checks pass on the intended release configuration.

**Acceptance:** security-reviewed dependency graph, repeatable Devnet evidence, confirmed transaction/account state, exact fee/lock verification, recovery tests, docs and production operator approval. Mainnet remains locked before all gates pass.

## Phase 3 — trading reliability and market data

- Verify actual Jupiter referral account and fee-mint token accounts against the live deployment.
- Verify Webacy live response behavior and unavailable/unknown cases.
- Add quote/transaction reconciliation, idempotent submission tracking and user-visible finality state.
- Improve market-data freshness and provider-health observability without presenting missing values as zero.
- Keep AI explanations read-only and grounded in the same current snapshot shown to the user.

**Acceptance:** provider live/negative-path evidence, transaction reconciliation tests, no duplicate execution and reviewed observability/privacy controls.

## Explicitly out of scope for the current release

- A WELP-owned custom bonding curve or Raydium graduation program.
- An active WELP protocol treasury fee or 60/40 distribution.
- Production vault custody, delegated execution or automatic trade management.
- A separate Python live-trading daemon or an unattended signer.
- Synthetic prices, paper fills presented as real, guaranteed returns, automatic listings or guaranteed graduation.

Every new feature must update README.md, the relevant docs record, tests and the release gates in the same change.
