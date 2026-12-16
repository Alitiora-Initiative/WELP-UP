# WELP-UP Web3 and production security audit

**Review date:** 16 December 2026 (production follow-up)  
**Repository:** `Alitiora-Initiative/WELP-UP`  
**Production domain:** https://welpup.fun  
**Production commit verified:** `990cd49ed3d103293e64976941e0ff929c332e70`  
**Hardening PR:** [#101 — Audit: lock Mainnet RPC proxy to PoolConfig creation](https://github.com/Alitiora-Initiative/WELP-UP/pull/101) (`audit/mainnet-rpc-hardening-20261215`). Always verify the current PR head and its latest CI run before merge.

## Executive result

The source code has a dedicated Mainnet PoolConfig approval path for the exact WELP partner wallet. It is separate from token launch, pool creation, swaps, fee claims and migration. The wallet signs only after the app has checked the Mainnet genesis hash, checked for an existing matching config, simulated the transaction and displayed an exact rent/fee/balance quote.

**The public production deployment is now on `990cd49`, and the Mainnet RPC route exists. However, that deployed route still has a broader DBC-instruction validator than the strict allowlist added in PR #101. Do not initialize Blitz or Titan until PR #101 is merged, deployed, and the production POST smoke tests pass.**

This is an application and integration review, not a formal penetration test, independent smart-contract audit or guarantee of protocol behavior.

## Scope and evidence

Reviewed source areas include:

- Mainnet RPC proxy and server RPC selection;
- Meteora DBC configuration builder, tier constraints and fee settings;
- Mainnet transaction preparation, simulation, signing, broadcast and account read-back;
- Wallet Standard sign and sign-and-send handling, including mobile wallet handoff;
- read-only pool, token, portfolio and status API boundaries;
- repository security tests, CI workflow and production deployment workflow;
- release, production-readiness and Mainnet operator documentation.

Production evidence was taken from Vercel's project/deployment metadata and the operator-provided production PowerShell probe. A full browser crawl and a direct Mainnet on-chain account inspection were not available in this review environment; those items are explicitly not marked as passed.

## Findings

### Critical — The deployed RPC relay is not yet restricted to one config-creation instruction

The production alias currently points to deployment `dpl_8tXFCZfNkTseyeezhhNgFDVTtrur`, commit `990cd49ed3d103293e64976941e0ff929c332e70` (`READY`, Production). The `/api/status` endpoint returned HTTP 200 and reported `mainnet-beta`, `mainnetConfigInitializationEnabled: true`, and both Blitz/Titan configs as `not_configured` with empty addresses. A GET to `/api/mainnet-config/rpc` returned HTTP 405 with `x-matched-path: /api/mainnet-config/rpc`, confirming the POST-only route exists. This supersedes the earlier 15 December observation of the older deployment returning 404.

The currently deployed route still validates only that the transaction fee payer is the configured partner wallet and that at least one instruction targets the Meteora DBC program. That is broader than the stated PoolConfig-only purpose. PR #101 replaces this with the strict validator described below, but that code is not yet in the production deployment.

**Required action:** do not approve either PoolConfig initializer yet. Merge the strict PR after CI checks pass, wait for the Hobby deployment window, deploy once, verify the exact production SHA and run same-origin POST smoke tests for `getGenesisHash`, the partner-filtered PoolConfig query, quote/simulation, and rejection of any non-`create_config2` transaction. Do not upgrade or bypass plan limits.

### High — RPC transaction relay was broader than its purpose

The source RPC proxy originally accepted any transaction with the configured partner wallet as fee payer and at least one instruction for the Meteora DBC program. That was broader than the route's stated purpose of relaying one PoolConfig creation.

The hardening branch replaces that check with a dedicated policy that accepts only:
- one fixed 1,000,000-unit compute-budget instruction;
- one Meteora DBC `create_config2` instruction;
- the exact partner wallet as fee payer, fee claimer, leftover receiver and payer;
- the WSOL quote mint, System Program, DBC event-authority PDA and DBC program accounts;
- exactly the partner and ephemeral PoolConfig account as transaction signers;
- a valid temporary PoolConfig partial signature before simulation and complete valid signatures before broadcast;
- preflight-enabled submission, base64 encoding and no more than three retries.

Additional instructions, priority-fee instructions, swaps, claims, pool initialization, migrations and unrelated DBC instructions are rejected. The validator also requires explicit `sendTransaction` options: `encoding: "base64"`, `skipPreflight: false`, and an integer `maxRetries` from 0 through 3. This avoids relying on Solana RPC defaults, which otherwise use base58 encoding and continue retrying until the transaction is finalized or its blockhash expires when `maxRetries` is omitted. The current browser sender supplies preflight-enabled submission with three retries. Dedicated regression tests cover omitted and unsafe send options. Check the latest PR #101 head and its latest CI/Snyk statuses before merge; prior green results do not apply automatically after a new commit. The strict validator remains on the PR branch and is not yet in Production.

### Medium — Secret-scanning action uses a moving reference\n\nThe CI workflow invokes `trufflesecurity/trufflehog@main`. A moving branch can change without a repository commit, which weakens reproducibility of the security pipeline. Pin this action to a reviewed immutable commit SHA and keep its version updates explicit.\n\n### Medium — Per-instance request rate limiting is not a global quota

The RPC route uses an in-memory per-instance counter keyed from the request IP headers. On a serverless platform, separate instances do not share that state. Treat it as an abuse guard, not a durable global limit. Keep the strict RPC and transaction allowlists as the primary safety boundary; add Vercel Firewall/WAF rate limits or a durable shared limiter if observed traffic justifies it.

### Medium — Production POST smoke tests remain outstanding

Production `/api/status` now verifies the deployed release SHA and Mainnet cluster. A GET request to the RPC path returns 405, as expected for a POST-only JSON-RPC handler, and its matched-path header confirms the route exists. This GET does not prove that the same-origin JSON-RPC path accepts only the intended calls or rejects malicious transactions. The strict validator has been tested in CI, but the corresponding POST smoke tests must be run against the deployed hardened build before any wallet approval.

## Configuration review

The source configuration matches the current tier specification:

| Setting | Blitz | Titan |
|---|---:|---:|
| Initial FDV target | 18 SOL | 28 SOL |
| Graduation FDV target | 35 SOL | 85 SOL |
| Supply | Creator-selected, 1–1,000,000,000 | Fixed 1,000,000,000 |
| Base decimals | 6–9 | 6–9 |
| Quote-reserve threshold | 14.617236932 SOL | 30.995538807 SOL |

Both profiles use a 99% opening timestamp anti-sniper fee, creator-selected 1–5 minute duration, linear or exponential decay, and a 1%–5% terminal-fee cap. The SDK-derived actual ending fee is checked against the cap. The PoolConfig enables Meteora's minimum-fee first-swap exception; WELP only uses that exception in the creator's bundled `createPoolWithFirstBuy` instruction with no referral account. The DBC config uses a 50% creator share of the post-protocol trading-fee share. With Meteora's 20% protocol share, the documented gross split is 40% creator, 40% partner and 20% protocol.

The separate 0.01 SOL pool-creation fee is split 0.009 SOL to the partner and 0.001 SOL to Meteora. It is not part of PoolConfig initialization rent or transaction fees.

These settings are source/configuration review results, not proof that a Mainnet PoolConfig exists. Both Mainnet config constants are empty in the reviewed source. Actual account existence, owner, discriminator and all decoded fields must be verified after initialization.

## Wallet and transaction review

The reviewed code:
- requires `solana:mainnet` and exact equality with the configured partner fee-claimer address;
- does not accept or store seed phrases or wallet private keys;
- uses a temporary config keypair in browser memory only and clears its secret bytes after completion or discard;
- verifies the Mainnet genesis hash before preparing;
- checks for an existing exact profile before creating another;
- simulates before opening the wallet approval prompt;
- displays rent, exact message fee, total debit and wallet balance;
- verifies the signed transaction message and signatures before broadcast;
- confirms the transaction and reads the PoolConfig back before reporting success.

The sign-and-send wallet path can broadcast inside the wallet after the user approves; WELP then compares the confirmed on-chain transaction message against the reviewed message. A submitted transaction that cannot be fully verified must be inspected by signature and must not be blindly retried.

## Trading terminal review — staged interface

The new `/trade` route reads only the verified `/api/pools` response, merges the new/graduating/graduated arrays by base mint, and requires a pool and config address before a row can be selected. A preselected mint from the URL is accepted only if it appears in that verified feed. The route does not call a quote API, transaction signer, `sendRawTransaction`, or Jupiter swap endpoint. Its Buy/Sell controls only change the displayed order direction; the Mainnet submit button remains disabled.

Token detail and portfolio rows link to the trade desk. The interface distinguishes active DBC pools from graduated DAMM v2 pools, but this is not yet a DAMM v2 swap implementation. The existing DBC swap helper still asserts Devnet and uses the Devnet connection; it must not be repointed at Mainnet without a dedicated security review, live simulation and wallet tests.

The following are future release gates, not passed controls:
- a fresh DBC quote and direct DBC Mainnet buy/sell transaction path;
- an independent DAMM v2 swap adapter for graduated pools;
- optional Jupiter route fallback with exact mint, route, fees, minimum output and quote expiry checks;
- wallet-owned token balance and sell percentage validation;
- slippage, impact and account-rent disclosure;
- real Trust Wallet, Phantom, Solflare, MetaMask and Backpack device tests;
- transaction signature reconciliation, retry controls and monitoring.

## What is still not verified

- The strict create_config2-only RPC validator is not yet on the observed Production deployment.
- No Blitz or Titan Mainnet PoolConfig was created or read back during this audit.
- No wallet transaction was signed, broadcast or funded by this review.
- Real Trust Wallet iOS/Android handoff and signing were not physically exercised.
- The actual DAMM v2 position/escrow balances and 50/50 permanent-lock terms have not been verified on Mainnet. The 50/50 figures remain configuration targets until chain state proves them.
- Meteora's deployed on-chain programs were not independently audited.

## Release decision

**Mainnet PoolConfig initialization: BLOCKED until the strict RPC allowlist is deployed and verified.**

After the hardened deployment, verify the deployed commit SHA and `/api/status`, then exercise same-origin `getGenesisHash`, the exact partner-filtered PoolConfig query, rent/fee quote and simulation. Confirm that the relay rejects arbitrary DBC instructions, extra instructions, changed accounts and unsafe send options. Only then should the partner wallet owner consider reviewing a Blitz transaction. Titan is a separate config and a separate wallet approval.
