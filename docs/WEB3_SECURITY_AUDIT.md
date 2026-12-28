# WELP-UP Web3 and production security audit — historical review with current addendum

## Current funds-integrity source review — 28 December 2026

**Reviewed branch:** `fix/funds-accounting-freshness-and-exact-costs`  
**Production baseline:** source SHA `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5`, protected workflow [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006).  
**Release state:** source changes are not yet Production; merge, CI and an explicitly approved protected deployment are still required.

The reviewed source enables all three Mainnet DBC fee-claim types with separate role checks: original creator trading-fee claims, configured WELP partner trading-fee claims across verified non-migrated pools, and configured WELP platform pool-creation-fee claims across verified pools. The old one-pool partner-trading pilot is retired. This does not enable DBC claims after graduation or DAMM v2 position-fee claims.

Funds-integrity changes in the branch:
- Rewards requests an uncached origin pool scan with `fresh=1`; previous figures are marked stale during refresh, money values are withheld on failed/incomplete reads, and claim controls remain hidden until full pagination and PoolConfig discovery succeed.
- Current creator/partner accruals and pool-creation claim bits remain identified as on-chain facts. Aggregate lifetime splits and inferred settled/claimed totals are explicitly estimates because Meteora rounds creator/partner splits on each swap.
- Transaction-cost quotes validate the full pre/post balance set and require exact lamport reconciliation. Even a one-lamport unexplained debit blocks the wallet prompt.
- Readiness checks remain read-only: they simulate SDK-built claim transactions but report no wallet signature and no submission.

The dedicated Mainnet claim policy is unchanged in principle: live pool/config/creator/partner authority, migration state and accrued balances are independently checked; the server rebuilds the exact pinned-SDK message; signed messages must match; transactions are simulated and confirmed; uncertain submissions are not automatically replayed. The server does not hold or use user signing keys.

This is a source review only, not an independent audit and not proof that new claim permissions have reached Production. Verify the exact deployed release SHA and role-specific status flags after the approved protected release.


**Original review date:** 17 December 2026 (historical baseline; see current addendum below)  
**Repository:** `Alitiora-Initiative/WELP-UP`  
**Production domain:** https://welpup.fun  
**Original reviewed deployment:** `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` at source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7` (superseded).  

## Current addendum — 26 December 2026

**Repository baseline immediately before the previous audit refresh:** `main` was at `80bcc295d91634fc917554a719c5edd5e41082cd`. PR #202 refreshed this addendum and merged as `0f4bfc4cf4077532cdd36828e168a5a9d90c9bb2`; its post-merge CI run [51970543577](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51970543577) completed successfully, including the Meteora DBC launchpad checks and Secret Scanning. These SHAs describe the dated audit snapshot, not a claim that current `main` or Production still points to either revision.

**Latest application-code baseline and post-merge validation — 26 December 2026:** PR #209 merged at `598d4988e703a14bd8dcd4a58a833c157f641cd5`, refreshing Production Readiness and correcting the superseded PR #155 creator-launch warning. PR #210 merged at `1990e797f6071d8802a9740a66e9a65ac165d9bc`, adding route-specific Open Graph and Twitter metadata to all 19 static and dynamic page routes. Main CI run [51995030023](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51995030023) passed all 44 project checks and Secret Scanning for that application-code baseline. PRs #211, #212 and #213 then made audit-only documentation, deployment-runbook and regression-test updates; they did not change application runtime code beyond PR #210. The latest checked main-branch CI after PR #213, run [51996716929](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51996716929), also passed 44/44 checks and Secret Scanning. Production remains on SHA `898e1f9`; the application-code baseline `1990e797f6071d8802a9740a66e9a65ac165d9bc` is not yet on `welpup.fun`. Compare exact SHAs rather than a commit-count estimate because main also contains documentation-only merges.

**Production deployment:** Vercel still reports deployment `dpl_9bntfUMKzyb1cBiZYSe2swmfM1P7` as `READY` for `welpup.fun`, built from `main` at source SHA `898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a`. The merged work after PR #191 has not yet been published to the Production alias. Do not treat the newer Git `main` SHA as deployed until the protected manual Production workflow publishes it and the live release SHA is checked.

**Merged work since the previous addendum:**
- PR #194 unified WELP orange brand accents while preserving semantic success, warning, error, information and buy/sell colors.
- PR #195 standardized page gutters, mobile spacing and heading rhythm.
- PR #196 aligned Trade and Devnet workspace surfaces with the shared charcoal/orange design.
- PR #197 refreshed Creator Fees and Portfolio and corrected the Portfolio description of live verified-pool DBC trading.
- PR #198 polished Token Details surfaces and actions while preserving on-chain, receipt, anti-sniper and buy/sell state distinctions.
- PR #199 fixed the active Devnet Evidence page's stylesheet import/class mismatch, aligned certification cards and corrected its feature disclosure.
- PR #200 corrected the Safety creator-launch explanation and split System Status into explicit feature-boundary sections.
- PR #201 refreshed Privacy Policy and Terms, documented current browser-local storage and external read-only market-data providers, and replaced stale UX guidance.
- PR #202 refreshed this current security audit addendum and added a regression check to keep the source baseline distinct from the deployed Production SHA.
- PR #209 corrected the current Production Readiness feature boundary and recorded the live-versus-source SEO mismatch; it also reclassified the resolved PR #155 launch blocker as historical.
- PR #210 added per-route Open Graph and Twitter metadata, including dynamic token detail URLs, and regression coverage for all 19 page routes.
- PR #211 refreshed the Production Readiness and security audit snapshots after the social metadata merge; its changes are documentation and regression tests only.
- PR #212 refreshed the Vercel runbook and added deployment-time SEO smoke checks; it is documentation/test-only.
- PR #213 clarified the separation between the application-code SHA and later audit-only changes; it is documentation/test-only.

These changes are presentation, user-facing copy, route metadata and documentation regression coverage. They do not alter wallet signing, quote construction, transaction submission, fee-claim eligibility, relay allow-lists, SDK versions or Mainnet configuration.

**Production observations recorded on 26 December 2026:**
- `/api/health`: HTTP 200.
- `/api/status`: HTTP 200; reports Mainnet and release SHA `898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a`. Creator launches, verified-pool Mainnet DBC trading and eligible original-creator DBC fee claims are enabled within their documented boundaries. General WELP partner claims remain restricted to the exact single-pool Admin pilot.
- `/api/pools`: HTTP 200; operational, one verified pool, complete cursor pagination, no scan errors and no truncated result.
- Vercel production runtime-error aggregation: no runtime errors in the preceding 24 hours.
- The latest deployment listing still shows the Production alias serving SHA `898e1f9`, not current `main`.
- **Live SEO mismatch:** the deployed sitemap still lists `/portfolio` and omits `/pool-stages`; `/portfolio` and `/rewards` are still indexable in the live HTML; several routes still emit the homepage canonical and homepage Open Graph URL. `main` now contains the corrected sitemap, no-index metadata and route-specific canonical/Open Graph/Twitter metadata; these corrections await the protected Production release.

**Current Mainnet feature boundary:** creator-owned launches prepare a matching creator-owned PoolConfig and an atomic DBC pool-plus-positive-first-buy transaction, with live quote, simulation, explicit wallet approval, confirmation and on-chain read-back. Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools. Original-creator DBC fee claims are enabled only for eligible verified, non-migrated pools. General partner claims remain restricted to the exact single-pool Admin pilot. DAMM v2 manual migration, integrated position-fee claims and graduated-pool DBC swaps remain gated. PoolConfig destination and allocation settings are not proof of a migrated Mainnet position NFT or escrow lock.

Meteora's published standard WSOL keeper threshold does not establish automatic migration for WELP's custom Blitz/Titan quote-reserve thresholds. Other conditional keeper eligibility for these pools remains unverified; do not promise automatic migration.

A successful Trust Wallet Mainnet creator launch with its bundled first buy was confirmed on 18 December 2026, with a receipt recording +133.996229 WLP. That receipt does **not** prove a separate follow-up buy, partial sell, full sell, wallet rejection/timeout recovery, or support across every wallet and device. The live runtime status continues to distinguish the recorded receipt from broader end-to-end certification.

### Remaining verification

- Complete controlled standalone Mainnet DBC follow-up-buy, partial-sell and full-sell receipt tests, with exact quote, simulation, wallet approval and post-trade balance read-back.
- Complete controlled Trust Wallet browser-extension and mobile tests separately, plus Phantom/Solflare real-device checks; verify rejection, timeout and uncertain-submission handling without retrying an uncertain signature.
- Publish the merged commits through the protected manual Production workflow only after explicit owner approval; then verify the deployed SHA and repeat the public health, status and pool checks.
- Keep general partner claims, DAMM v2 migration, LP claims and graduated-pool swaps under their existing gates until separate authorization and on-chain position/venue evidence exists.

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
- The Launch Studio has updated typography, lighter card surfaces and shorter onboarding copy. Creator Mainnet launch remains enabled in code behind exact quotes, simulation, explicit wallet approval and post-transaction read-back. A successful Trust Wallet Mainnet creator launch and atomic first buy was confirmed on 18 December 2026; this is one wallet/device receipt and does not certify every wallet or standalone buy/sell flow.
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

Both profiles use a 99% opening timestamp anti-sniper fee, creator-selected 1–5 minute duration, linear or exponential decay, and a 1%–5% terminal-fee cap. The SDK-derived actual ending fee is checked against the cap. The PoolConfig enables Meteora's minimum-fee first-swap exception; WELP only uses that exception in the creator's bundled `createPoolWithFirstBuy` instruction with no referral account; the creator must select a positive initial-buy SOL amount, and pool-only/no-buy launches are not supported. The DBC config uses a 50% creator share of the post-protocol trading-fee share. With Meteora's 20% protocol share, the documented gross split is 40% creator, 40% partner and 20% protocol.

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
- A successful real-device creator Mainnet launch has not yet been recorded, even though creator-owned config and atomic pool-plus-first-buy launch code is enabled.
- A full real-device Trust Wallet test of the Titan approval path is still outstanding. Blitz's partner transaction did succeed and is finalized; do not ask the partner to sign it again.
- DAMM v2 position NFTs, escrow accounts, balances and permanent-lock conditions have not been independently decoded and verified on Mainnet.
- Meteora's deployed on-chain programs have not been independently audited. This repository review is not a formal smart-contract audit or penetration test.

## Release decision

**Blitz partner initialization: COMPLETE and read back.** Its Admin setup control must remain disabled, and no second Blitz transaction should be prepared.

**Titan partner initialization: COMPLETE.** Its finalized signature and exact account are recorded above. Its setup control must be permanently disabled; no second Titan initialization may be prepared or approved.

Both supplied partner initialization transactions are finalized. Their receipts do not prove a creator-owned token launch end-to-end and do not enable swaps, fee claims or DAMM v2 migration.
