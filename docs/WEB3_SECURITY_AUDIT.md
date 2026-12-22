# WELP-UP Web3 and production security audit — historical review with current addendum

**Original review date:** 17 December 2026 (historical baseline; see current addendum below)  
**Repository:** `Alitiora-Initiative/WELP-UP`  
**Production domain:** https://welpup.fun  
**Original reviewed deployment:** `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` at source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7` (superseded).  
> **Current launch-flow correction — 22 December 2026:** The creator's first buy is optional and the field is blank by default. Blank uses Meteora `createPool` and creates the pool without a purchase; a positive creator-selected amount uses the SDK `createPoolWithFirstBuy` path. No WELP-set product maximum or fixed default purchase is applied. Executable limits are still bounded by wallet balance, Solana's u64/transaction format, current pool liquidity, SDK quote validity and exact simulated debit. New creator PoolConfigs enable `enableFirstSwapWithMinFee` so the exception applies only to the bundled optional first swap; later trades follow the timestamp-based anti-sniper schedule. The creator RPC accepts only a config transaction, the exact pool-only transaction, or the exact SDK pool-plus-optional-first-buy transaction. It rejects every other instruction shape. The 18 December WLP transaction remains immutable historical evidence: the creator selected 0.000123 SOL, received 133.996229 WLP and paid an actual 0.0262512 SOL net debit. That amount is not a requirement or default for future launches.

> **Current launch-flow correction — 22 December 2026:** New creator launches now use Meteora `createPool` without `createPoolWithFirstBuy`. The launch PoolConfig sets `enableFirstSwapWithMinFee=false`; the first later trade is not exempted from the timestamp-based anti-sniper schedule. The creator RPC simulation and broadcast allowlist now requires the fixed compute-limit plus exactly one no-purchase DBC pool-initialization instruction and rejects swap, WSOL, ATA and extra instructions. The 18 December 2026 WLP transaction remains an immutable historical legacy receipt: 0.000123 SOL purchase, 133.996229 WLP received, and 0.0262512 SOL actual net debit. This is an update to the current implementation; older sections below document prior design snapshots.


## Current addendum — 20 December 2026

Vercel deployment metadata reports `welpup.fun` on READY deployment `dpl_FXDFancjEDoScyWqtDo2ZBNJ2EUU`, source SHA `99a5cd0369a0f0c946c611f7fc6a2c7b757e3182` from `main`. This was the Production release during the 20 December API verification; PR #185 has since merged new source to `main` at `2f9f66124d85d41624b587a3e28833bcb977adc7`, which is not yet the Production deployment. Live `/api/status`, `/api/meteora-dbc/status` and `/api/pools` responses were retrieved at 17:59 UTC and returned HTTP 200. No live wallet/browser transaction was signed during this audit.

The current Mainnet feature boundary is: creator-owned launches and verified, non-graduated DBC buys/sells enabled; original-creator DBC fee claims enabled for verified, non-migrated WELP pools; general partner claims disabled except the exact single-pool admin pilot; DBC PoolConfigs target DAMM v2 with a 50/50 permanent-lock allocation; Meteora keeper eligibility is unconfirmed for WELP's custom WSOL thresholds; WELP manual migration submission and DAMM v2 position-fee claims remain disabled. A historical Mainnet creator-launch transaction is recorded for 18 December 2026; it included a 0.000123 SOL purchase. New launches do not bundle a purchase; this does not certify every wallet/device or standalone trade path.

### Wallet-provider compatibility finding

Trust Wallet's Solana browser-extension provider has a public, unresolved issue reporting signatures that do not verify against the advertised public key and transactions that fail to land. The issue describes a particular browser-extension test environment; it is not evidence that every Trust Wallet version, mobile app or platform is affected. The upstream provider repository is archived. WELP's sign-and-send path previously validated only that the provider returned 64 bytes and did not locally prove that the signature matched the exact reviewed transaction and connected fee-payer key. PR #185 merged this verification and its regression tests to `main` at `2f9f66124d85d41624b587a3e28833bcb977adc7`. The PR CI run [50660988976](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50660988976) and post-merge `main` CI run [50661125508](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50661125508) both passed, including wallet tests, the production build and dependency audit. This change is not yet deployed to the Production alias. See [Trust Wallet provider issue #777](https://github.com/TrustWallet/trust-web3-provider/issues/777). This is an integration compatibility issue, not a claim that the recorded 18 December Mainnet launch receipt is invalid.

### Remaining verification

- Complete controlled Trust Wallet browser-extension and mobile tests separately, plus Phantom/Solflare on real devices; verify rejection, timeout and uncertain-submission handling.
- Complete separate standalone Mainnet buy and sell receipt tests; the 18 December launch + first-buy receipt does not prove those flows.
- Publish merged `main` through the protected manual Production workflow, then verify deployed SHA and the three public status/feed APIs again.
- Keep general partner claims, DAMM v2 migration and LP claims under their existing gates until separate authorization and on-chain position/escrow evidence exists.

## Historical follow-up snapshot — 17 December 2026

## Historical follow-up status — 17 December 2026

### Verified Production release — workflow #30

The deployed release is the exact `main` SHA recorded above. The protected workflow synced the existing Helius RPC and Pinata Production secrets, passed the Helius Mainnet health check, built the Next.js application, assigned `welpup.fun` and passed its final production smoke tests.

- `/api/status`: Mainnet and exact release SHA verified; both shared partner configs are live-verified and immutable (2 of 2); creator launch code is enabled but end-to-end real-device verification is pending; DBC buys/sells and original-creator DBC claims are enabled within verified-pool rules; partner claims stay restricted; DAMM v2 destination, keeper eligibility, manual WELP migration and post-migration fee claims are distinct states.
- `/api/pools`: operational; cursor pagination complete; no scan errors; Blitz and Titan summaries both report ready; zero real pools currently discovered.
- Helius integration: direct server-side RPC only. No webhook endpoint, authentication token or Dashboard webhook registration is required.
- Runtime logs: no error or fatal records for the deployment in the checked 30-minute window.
- The 15 major public HTML routes returned HTTP 200 and exactly one H1 in the server-rendered checks. Route metadata is now specific, and the Trade search field's accessible name is included in the deployed source. The served CSS confirms that only the navigation label receives the lime hover glow; the icon and row remain neutral.
- These checks were server-rendered HTML, API and served-CSS checks—not browser-rendered screenshots or real-device, keyboard-only or wallet-browser certification.

**Blitz is initialized and finalized.** PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; finalized 16 December 2026 at 19:46:56 UTC (22:46:56 EAT).

**Titan is initialized and finalized.** PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`; finalized 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT).

**Titan partner initialization: COMPLETE.** Both shared partner-owned PoolConfigs are closed to repeat setup.

Both partner receipts remain finalized and closed to repeat initialization. Blitz PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs` was finalized 16 December 2026 at 19:46:56 UTC (22:46:56 EAT), transaction `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`. Titan PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn` was finalized 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT), transaction `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`.

## Current UI audit follow-up — PR #133, deployed in workflow #30

PR #131's 980px drawer, inert closed navigation, focus containment, Escape behavior and scroll locking are in Production. PR #133 corrected the final CSS cascade so the navigation row stays transparent, the SVG icon stays neutral and only the label receives the lime text glow; the active icon also has no green background. PR #133 also added route-specific titles/descriptions/canonicals, an accessible name for Trade search and regression tests for the effective CSS override. These changes are included in deployment `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` at source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7`. The served stylesheet was inspected on the live domain and contains the expected final override.

## Historical audit snapshots

The detailed findings below preserve older release and audit snapshots. They are dated historical evidence and must not be interpreted as the present Production deployment or as permission to repeat a partner setup transaction.

## Historical Production release check — 17 December 2026 (workflow run #26)

Vercel deployment `dpl_3Jb3r6nUN4CNSTwUuvrg17kB5fKc` reached READY and was assigned to `welpup.fun`. Deployment metadata confirms source SHA `c9041d3194d1248c1c36639794cc2c86d4569938`. The protected workflow synced the existing Helius and Pinata secrets, passed the Helius Mainnet health check, completed the Next.js production build and alias assignment, then passed the complete smoke check. `GET /api/status` returned HTTP 200 with exact release SHA, Solana Mainnet, two verified immutable shared partner configs, Helius and Pinata configured, creator-launch code enabled, and the intended disabled swap/claim/migration boundaries.

A subsequent independent live request to `GET /api/pools` returned HTTP 200 but `state: partial`. Its Blitz and Titan VirtualPool scans failed with JSON-RPC `-32602` because the first Helius `getProgramAccountsV2` request included `paginationKey: null`. PR #118 corrects that request, adds `isPartnerOwned` to the PoolConfig response, and changes the homepage card to distinguish verified partner configuration from the absence of an active pool with an observed swap. It merged as `f022e4ab44c71cd66f944e8e0be81ef1a56b75e4`; PR CI and main CI run `49988302121` passed. This was the earlier pre-PR-118 production snapshot. It was subsequently superseded by deployment `dpl_6FPgHDPt3ZJtinkScJpow6cswBES`, which includes PR #118 and has since been independently verified with an operational `/api/pools` feed.

The previous `/api/status` HTTP 500 from workflow #25 was a separate issue: the initial PoolConfig discovery request had sent a null cursor. PR #116 fixed that. The later PR #118 fix covers the independent VirtualPool scan in `/api/pools`. The release is fully checked only after the next protected Production run and a follow-up `/api/pools` request confirm both Blitz and Titan scans complete with no `scanErrors`.

No additional partner setup, wallet signing, SOL payment, swap, fee claim or DAMM v2 migration is required for this code fix.

## Helius integration scope

WELP-UP uses the server-side Helius Mainnet RPC credential for cursor-paginated pool and PoolConfig discovery. Solana RPC responses remain the source of truth. A push webhook is not required for this read path, so the optional Raw webhook receiver, its dedicated authentication secret and the dashboard registration workflow are being removed from the application. No Helius webhook should be created for WELP-UP. This does not affect Mainnet RPC health, the pool scanner, or the verified Blitz/Titan partner PoolConfigs.

## Historical deployed feature set — 17 December 2026

- Public status verification starts from the exact recorded Blitz and Titan receipt addresses, not empty legacy config constants. It reports partner setup immutable only when both accounts are read from RPC, decoded as Meteora DBC accounts and match their expected SDK profiles; each finalized transaction link is included.
- Config-account and VirtualPool discovery use Helius `getProgramAccountsV2` cursor pagination. The scan follows the cursor until null; repeated cursors and invalid pages fail visibly. The hard 250-pool response ceiling is removed.
- The `/coins` UI renders 24 entries per page, and each mint retains its own `/token/[mint]` detail page. The server-side API still performs a stateless complete scan; at substantially larger scale, add an indexed persistent read cache rather than weakening on-chain verification.
- The Launch Studio has updated typography, lighter card surfaces and shorter onboarding copy. Creator Mainnet launch remains enabled in code behind exact quotes, simulation, explicit wallet approval and post-transaction read-back. A Trust Wallet Mainnet creator-launch receipt was confirmed on 18 December 2026; that legacy transaction included a purchase. New launches no longer bundle one and the receipt does not certify every wallet or standalone buy/sell flow.
- Mainnet DBC buys/sells and original-creator DBC fee claims are enabled within verified-pool rules; general partner claims remain restricted to the exact one-pool admin pilot. DBC PoolConfigs target DAMM v2, but automatic keeper eligibility for WELP's custom WSOL thresholds is unconfirmed; WELP manual migration submission is disabled and DAMM v2 position-fee claims are not integrated. No new wallet signing capability is added to those paths.

Helius documents `getProgramAccountsV2` as cursor-paginated: its result includes accounts and paginationKey, and callers continue until the cursor is null. See the Helius SDK V2 RPC types: https://github.com/helius-labs/helius-sdk/blob/main/src/types/types.ts.

## Historical executive result (original pre-Blitz audit snapshot)

The production source has a strict Mainnet partner Admin relay for one Meteora `create_config2` instruction and a separate creator-owned launch path. Creator launches are enabled in code and include live cost quotes, simulation, explicit wallet approval and post-confirmation read-back. Mainnet DBC buys/sells and original-creator DBC fee claims are enabled within verified-pool rules; general partner claims remain restricted to the exact one-pool admin pilot. DBC PoolConfigs target DAMM v2, but automatic keeper eligibility for WELP's custom WSOL thresholds is unconfirmed; WELP manual migration submission is disabled and DAMM v2 position-fee claims are not integrated.

**PR #105 did reach Production, but the reported `-32001` error persisted at broadcast.** The previous change corrected the simulation signature gate; it did not resolve the later send-stage signature rejection. The follow-up audit removes a second custom Node Ed25519 verifier and uses the pinned Solana `Transaction.verifySignatures(true)` implementation for all required signers, with separate missing-signature diagnostics. This change is only on the audit branch until CI and review complete. A real-device Mainnet test is still required.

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

## Historical findings at the original audit snapshot

### Resolved in Production — The Admin RPC relay is restricted to one config-creation instruction

The production alias currently points to deployment `dpl_5L8R6HX17ZUSXuyF78sQKn7PqskV`, commit `09764101e6a9d5c2a13cd5a8603c683319b2da77` (`READY`, Production). The Admin component source on that release has the corrected separation between partner PoolConfig initialization and creator token launches. The operator's screenshot still displayed the older footer, which is consistent with an already-open/cached browser bundle; hard-refreshing is needed to confirm the current UI text. The POST-only RPC route has not yet passed a live signed wallet transaction test.

### High — RPC transaction relay was broader than its purpose

The source RPC proxy originally accepted any transaction with the configured partner wallet as fee payer and at least one instruction for the Meteora DBC program. That was broader than the route's stated purpose of relaying one PoolConfig creation.

The Production policy accepts only:
- one fixed 1,000,000-unit compute-budget instruction;
- one Meteora DBC `create_config2` instruction;
- the exact partner wallet as fee payer, fee claimer, leftover receiver and payer;
- the WSOL quote mint, System Program, DBC event-authority PDA and DBC program accounts;
- exactly the partner and ephemeral PoolConfig account as transaction signers;
- the temporary PoolConfig signer and configured partner wallet as required signers; simulation validates the exact instruction shape, while broadcast requires both signatures to be present and valid;
- preflight-enabled submission, base64 encoding and no more than three retries.

Additional instructions, priority-fee instructions, swaps, claims, pool initialization, migrations and unrelated DBC instructions are rejected. The validator rejects an explicit `skipPreflight: true`, any explicit encoding other than `base64`, and any supplied `maxRetries` outside the integer range 0 through 3. Wallet Standard's `signAndSendTransaction` feature does not expose JSON-RPC's `encoding` option, and some wallet providers omit optional send fields. After validating the signed transaction and rejecting unsafe overrides, the same-origin relay enforces `encoding: "base64"`, `skipPreflight: false`, `preflightCommitment: "confirmed"`, and `maxRetries: 3` (or a lower supplied retry count) before forwarding to Solana. This keeps preflight enabled and bounds upstream retries without requiring the wallet feature to supply JSON-RPC-only fields. Dedicated regression tests cover Wallet Standard's option shape and unsafe overrides. PR #105 deployed this strict relay. The follow-up audit branch adds missing-signer diagnostics and replaces the duplicate Node crypto check with web3.js canonical signature verification; that follow-up is not yet in Production.

### Medium — Secret-scanning action uses a moving reference\n\nThe CI workflow invokes `trufflesecurity/trufflehog@main`. A moving branch can change without a repository commit, which weakens reproducibility of the security pipeline. Pin this action to a reviewed immutable commit SHA and keep its version updates explicit.\n\n### Medium — Per-instance request rate limiting is not a global quota

The RPC route uses an in-memory per-instance counter keyed from the request IP headers. On a serverless platform, separate instances do not share that state. Treat it as an abuse guard, not a durable global limit. Keep the strict RPC and transaction allowlists as the primary safety boundary; add Vercel Firewall/WAF rate limits or a durable shared limiter if observed traffic justifies it.

### Historical High finding — broadcast confirmation failure (resolved by PRs #107 and #108)

At the time of the original audit, the Admin flow returned a send-stage signature-policy error after the wallet handoff. That issue was subsequently corrected: the relay now normalizes Wallet Standard's RPC-only send options after validating the exact signed transaction, and PR #108 added historical signature-status recovery after blockhash expiry. The Blitz transaction signature was later found finalized on Mainnet and its PoolConfig was independently decoded. The earlier message was a local confirmation/read-back failure, not an on-chain failure. Do not use this historical finding as a reason to retry Blitz.


### Historical Critical finding — Admin wallet account wrapper mismatch (resolved by PR #106)

The original snapshot showed a valid connected Trust address but the wallet rejected the Kit UI account wrapper as an invalid Wallet Standard account. PR #106 corrected this by resolving the original Wallet Standard account, verifying its address against the connected UI account and passing that original account object to the signing method. It also preserved the click-activation window for mobile/injected wallets. PR #106 was merged and its Production release is included in the current observed deployment lineage. This historical issue is not the current Titan setup blocker.

### High — Public metadata pinning endpoint had no abuse controls

The creator metadata endpoint can issue short-lived Pinata upload URLs and pin metadata JSON using the server-only PINATA_JWT. Before this audit branch, it had no per-IP request limit, same-origin check or declared request-body cap. This created an avoidable risk of third parties consuming the project's Pinata quota. The audit branch adds same-origin enforcement, a request-size cap and a bounded per-instance request limiter (20 requests per ten minutes). This limiter is not globally coordinated across Vercel instances; Vercel Firewall/WAF limits remain the stronger production control.


### Medium — Creator launch transactions use the public browser RPC, not the server Helius credential

The Admin initializer uses the same-origin server RPC relay, which can use the existing server-side Helius credential. The creator launch helpers instead construct a browser `Connection` from `getPublicRpcUrl(ACTIVE_CLUSTER)`, so creator config/pool quotes, simulations and broadcasts currently use the official public Mainnet RPC. The `/api/status` Helius check therefore describes server-side capacity, not the browser launch transaction path. The audit branch clarifies this in status output and documentation. For the first controlled launch, make one deliberate attempt only after checking the public RPC and wallet; do not retry repeated quote/simulation calls if it is throttled. A dedicated creator transaction relay would require a separate narrow instruction allowlist and security review before implementation.

### Medium — Production deployment workflow could consume quota on every main push

The production secret-sync workflow previously ran on push to main as well as manual dispatch and then invoked vercel deploy --prod. That could consume the Hobby daily deployment allowance after ordinary merges. The audit branch makes the workflow manual-only and adds release checks that distinguish creator launch code enablement from end-to-end verification and from disabled trading/claim/migration capabilities.

### Medium — Status and whitepaper contradicted the enabled creator launch path

Several status surfaces and the public whitepaper still said pool creation and first buy were disabled, despite MAINNET_CREATOR_LAUNCHES_ENABLED = true. The earlier audit PR updated /api/status, the compatibility status route, the System Status page and the whitepaper. They now say creator launch code is enabled but has not yet passed a successful real-device Mainnet test; swaps, DBC fee claims and DAMM v2 migration remain disabled. The earlier stale releaseSha mismatch was corrected: `/api/status` now prefers the exact protected-workflow `NEXT_PUBLIC_WELP_RELEASE_SHA` build value over the older `VERCEL_GIT_COMMIT_SHA` Git-link context.

## Configuration review

The source configuration matches the current tier specification:

| Setting | Blitz | Titan |
|---|---:|---:|
| Initial FDV target | 18 SOL | 28 SOL |
| Graduation FDV target | 35 SOL | 85 SOL |
| Supply | Creator-selected, 1–1,000,000,000 | Fixed 1,000,000,000 |
| Base decimals | 6–9 | 6–9 |
| Quote-reserve threshold | 14.617236932 SOL | 30.995538807 SOL |

Both profiles use a 99% opening timestamp anti-sniper fee, creator-selected 1–5 minute duration, linear or exponential decay, and a 1%–15% terminal-fee cap. The SDK-derived actual ending fee is checked against the cap. The current creator launch builder uses `createPool` when no first-buy amount is entered and `createPoolWithFirstBuy` when the creator selects an amount. The minimum-fee exception is restricted to that one eligible bundled swap. The DBC config uses a 50% creator share of the post-protocol trading-fee share. With Meteora's 20% protocol share, the documented gross split is 40% creator, 40% partner and 20% protocol.

The separate 0.01 SOL pool-creation fee is split 0.009 SOL to the partner and 0.001 SOL to Meteora. It is not part of PoolConfig initialization rent or transaction fees.

These settings are source/configuration review results, not proof that every arbitrary profile exists. Both partner-owned Mainnet PoolConfigs are recorded as finalized: Blitz `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs` and Titan `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`. Both fixed Mainnet config constants intentionally remain empty because runtime discovery locates and validates partner-owned accounts by fee-claimer and quote mint. The updated Admin code cross-checks the exact recorded Titan account and on-chain profile before showing its live-verification state.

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

## What is still not verified at the current source snapshot

- Titan's finalized partner-owned Mainnet PoolConfig receipt is recorded above. Admin must not prepare or submit another Titan setup transaction.
- The 18 December 2026 real-device creator launch used a bundled purchase; the current new-launch path instead creates the pool without a purchase.
- A full real-device Trust Wallet test of the Titan approval path is still outstanding. Blitz's partner transaction did succeed and is finalized; do not ask the partner to sign it again.
- DAMM v2 position NFTs, escrow accounts, balances and permanent-lock conditions have not been independently decoded and verified on Mainnet.
- Meteora's deployed on-chain programs have not been independently audited. This repository review is not a formal smart-contract audit or penetration test.

## Release decision

**Blitz partner initialization: COMPLETE and read back.** Its Admin setup control must remain disabled, and no second Blitz transaction should be prepared.

**Titan partner initialization: COMPLETE.** Its finalized signature and exact account are recorded above. Its setup control must be permanently disabled; no second Titan initialization may be prepared or approved.

Both supplied partner initialization transactions are finalized. Their receipts do not prove a creator-owned token launch end-to-end and do not enable swaps, fee claims or DAMM v2 migration.
