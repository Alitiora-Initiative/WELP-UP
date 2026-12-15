# WELP-UP Web3 and production security audit

**Review date:** 15 December 2026  
**Repository:** `Alitiora-Initiative/WELP-UP`  
**Production domain:** https://welpup.fun  
**Source commit reviewed:** `c24fbeeaf08042a75913ee53c9ed603b3515919d`  
**Hardening branch:** `audit/mainnet-rpc-hardening-20261215`

## Executive result

The source code has a dedicated Mainnet PoolConfig approval path for the exact WELP partner wallet. It is separate from token launch, pool creation, swaps, fee claims and migration. The wallet signs only after the app has checked the Mainnet genesis hash, checked for an existing matching config, simulated the transaction and displayed an exact rent/fee/balance quote.

**The public production deployment observed during this review is behind the source branch. Do not initialize Blitz or Titan from the current public build until the reviewed deployment is promoted and the RPC smoke test passes.**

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

### Critical — Production is still serving the previous commit

Vercel reported the `welpup.fun` Production alias on deployment `dpl_25MBBmkVWqNkDJKku8NbacePkhe1`, commit `a8d448928c213abc4d0b04f1c2ac12dc66fc1da3`. GitHub `main` is newer at `c24fbeeaf08042a75913ee53c9ed603b3515919d`.

The newer commit adds `POST /api/mainnet-config/rpc`. The operator-provided production probe returned a 404 HTML page for this route. The deployment workflow synced the server-side Helius/Pinata production secrets and its Helius Mainnet health check passed, but Vercel blocked the deploy because the Hobby daily deployment quota had been reached.

**Required action:** wait for the free-plan quota to reset, make one reviewed Production deployment, then verify the exact release SHA and the RPC route. Do not upgrade or bypass plan limits to perform this check. Do not prepare or sign the initializer on the old build.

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

Additional instructions, priority-fee instructions, swaps, claims, pool initialization, migrations and unrelated DBC instructions are rejected. A dedicated regression test suite is added to CI. The hardening branch passed CI at commit `f8ba25784e40f0b6fe19d9dbf112d002a83811e7` (run `49564449973`): lint, typecheck, all test scripts including the new RPC-policy suite, Next.js production build and secret scanning passed. `npm audit` reported zero vulnerabilities, including zero moderate-or-higher production dependency findings. The PR remains open and the fix is not deployed until it is merged and a Production deployment succeeds.

### Medium — Secret-scanning action uses a moving reference\n\nThe CI workflow invokes `trufflesecurity/trufflehog@main`. A moving branch can change without a repository commit, which weakens reproducibility of the security pipeline. Pin this action to a reviewed immutable commit SHA and keep its version updates explicit.\n\n### Medium — Per-instance request rate limiting is not a global quota

The RPC route uses an in-memory per-instance counter keyed from the request IP headers. On a serverless platform, separate instances do not share that state. Treat it as an abuse guard, not a durable global limit. Keep the strict RPC and transaction allowlists as the primary safety boundary; add Vercel Firewall/WAF rate limits or a durable shared limiter if observed traffic justifies it.

### Medium — Direct production route verification is blocked by the stale deployment

Vercel confirms the production domain is verified and aliased to the project. The supplied `/api/status` response reported `mainnet-beta` and release SHA `a8d448...`; the supplied RPC request returned HTML/404. Runtime logs were not available for a conclusive request-level review in this session. The 404 and commit mismatch are sufficient to block Mainnet initialization until deployment is corrected.

## Configuration review

The source configuration matches the current tier specification:

| Setting | Blitz | Titan |
|---|---:|---:|
| Initial FDV target | 18 SOL | 28 SOL |
| Graduation FDV target | 35 SOL | 85 SOL |
| Supply | Creator-selected, 1–1,000,000,000 | Fixed 1,000,000,000 |
| Base decimals | 6–9 | 6–9 |
| Quote-reserve threshold | 14.617236932 SOL | 30.995538807 SOL |

Both profiles use a 99% opening timestamp anti-sniper fee, creator-selected 1–5 minute duration, linear or exponential decay, and a 1%–15% terminal-fee cap. The SDK-derived actual ending fee is checked against the cap. The DBC config uses a 50% creator share of the post-protocol trading-fee share. With Meteora's 20% protocol share, the documented gross split is 40% creator, 40% partner and 20% protocol.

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

## What is still not verified

- The reviewed new RPC route is not yet on the observed Production deployment.
- No Blitz or Titan Mainnet PoolConfig was created or read back during this audit.
- No wallet transaction was signed, broadcast or funded by this review.
- Real Trust Wallet iOS/Android handoff and signing were not physically exercised.
- The actual DAMM v2 position/escrow balances and 50/50 permanent-lock terms have not been verified on Mainnet. The 50/50 figures remain configuration targets until chain state proves them.
- Meteora's deployed on-chain programs were not independently audited.

## Release decision

**Mainnet PoolConfig initialization: BLOCKED pending production deployment and RPC smoke test.**

After deployment, verify the deployed commit SHA, `/api/status`, same-origin `getGenesisHash`, partner-filtered PoolConfig query, rent/fee quote and simulation. Only then should the partner wallet owner review the Blitz transaction and choose whether to approve it. Titan is a separate config and a separate wallet approval.
