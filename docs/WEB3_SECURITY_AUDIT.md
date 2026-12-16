# WELP-UP Web3 and production security audit

**Review date:** 16 December 2026 (production follow-up)  
**Repository:** `Alitiora-Initiative/WELP-UP`  
**Production domain:** https://welpup.fun  
**Last observed Production commit:** `8b84ddf7104fe092ceed08b26719147572de58c3` (`dpl_HnxgCbK6CVesWxmJspNjzBqKzCwX`, READY)  
**Current source:** main includes the completed Blitz receipt/UI, historical signature recovery, dynamic tier status and fail-closed Titan candidate discovery. The latest merge CI passed; the source changes after the last Production deployment still require the protected manual release.

## Current follow-up status — 16 December 2026

This section supersedes any older status below that says Blitz is absent, that the Admin transaction still has the earlier -32001 signature-verification failure, or that Titan can be prepared without a fresh candidate check.

- **Blitz is initialized and finalized.** PoolConfig: HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs. Transaction: CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm. Finalized 16 December 2026 at 19:46:56 UTC (22:46:56 EAT). Actual debit: 0.0030382 SOL (0.0030282 rent + 0.0000100 network fee). Do not initialize Blitz again.
- **The earlier Admin wallet handoff and RPC send-policy issues have been fixed in merged source and reached Production.** Wallet Standard's omitted RPC-only options are normalized by the relay; the relay keeps preflight enabled, uses base64, and caps retries at three.
- **Blockhash expiry is no longer treated as proof of failure.** After a submission signature is returned, the client checks historical signature status and the finalized transaction before showing an unknown outcome, then verifies the PoolConfig account against the selected profile.
- **Titan is not yet initialized.** Current main re-discovers partner-owned configs immediately before preparing Titan, retains recognizable candidates even when a second RPC read fails, and blocks creation when an existing candidate cannot be fully verified. A failed or unavailable discovery must not be overridden or bypassed.
- The last observed Production build is still behind current main. The new Blitz receipt UI and candidate-aware Titan guard become live only after the protected manual Production workflow deploys the reviewed main commit.
- Creator-owned Mainnet launch code is enabled, but a successful real-device creator launch is not recorded. Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled. DAMM v2 position/escrow balances and permanent lock conditions are not independently verified.

The detailed findings below preserve the original pre-Blitz audit snapshot and its original release observations. Read them as historical evidence, not as a statement of the current Production or main status.

## Historical executive result (original pre-Blitz audit snapshot)

The production source has a strict Mainnet partner Admin relay for one Meteora `create_config2` instruction and a separate creator-owned launch path. Creator launches are enabled in code and include live cost quotes, simulation, explicit wallet approval and post-confirmation read-back. Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled.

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

### High — Broadcast signature rejection remains unresolved in Production

The user reports that the partner Admin flow still returns `-32001: The temporary PoolConfig signature is missing or invalid` after PR #105 reached Production. The error is generated by the send-stage signature policy, not the simulation gate changed by PR #105. The follow-up audit branch removes the duplicate custom Ed25519 check and reports missing PoolConfig signature, missing partner signature and invalid required signatures separately. CI must prove the exact signed-transaction cases. After merge and one controlled Production deployment, the user must retry the flow; a READY deployment alone does not prove that Trust Wallet preserved the ephemeral PoolConfig signature.


### Critical — Admin wallet approval passed a Kit UI account wrapper to Wallet Standard

The live Admin showed the correct Trust address and could prepare/simulate/price the transaction, but the wallet did not open and the UI reported `invalid account`. The cause is in the client-side wallet adapter: WELP resolved account-scoped Wallet Standard feature methods from the Kit UI account, then passed that UI wrapper as the `account` argument to `signTransaction` / `signAndSendTransaction`. Wallet Standard providers validate the account object against their own registered account objects and can reject a wrapper even when its address is correct. The Solana Kit wallet documentation explicitly requires converting the UI account with `getWalletAccountForUiWalletAccount` before invoking Wallet Standard methods.

The follow-up branch now resolves and stores the original Wallet Standard account, checks that its address matches the connected UI account, and passes that exact original object to both signing methods. Regression tests assert that the object passed to the provider is the original account, not the UI wrapper, and that signing fails closed when the mapping is missing. The Admin submission path also invokes the wallet method before any awaited block-height RPC call, preserving the user's click activation so mobile/injected wallets can open their approval UI. This correction is not in Production until the latest PR #106 head passes CI, is merged and receives the single approved Production release.

### High — Public metadata pinning endpoint had no abuse controls

The creator metadata endpoint can issue short-lived Pinata upload URLs and pin metadata JSON using the server-only PINATA_JWT. Before this audit branch, it had no per-IP request limit, same-origin check or declared request-body cap. This created an avoidable risk of third parties consuming the project's Pinata quota. The audit branch adds same-origin enforcement, a request-size cap and a bounded per-instance request limiter (20 requests per ten minutes). This limiter is not globally coordinated across Vercel instances; Vercel Firewall/WAF limits remain the stronger production control.


### Medium — Creator launch transactions use the public browser RPC, not the server Helius credential

The Admin initializer uses the same-origin server RPC relay, which can use the existing server-side Helius credential. The creator launch helpers instead construct a browser `Connection` from `getPublicRpcUrl(ACTIVE_CLUSTER)`, so creator config/pool quotes, simulations and broadcasts currently use the official public Mainnet RPC. The `/api/status` Helius check therefore describes server-side capacity, not the browser launch transaction path. The audit branch clarifies this in status output and documentation. For the first controlled launch, make one deliberate attempt only after checking the public RPC and wallet; do not retry repeated quote/simulation calls if it is throttled. A dedicated creator transaction relay would require a separate narrow instruction allowlist and security review before implementation.

### Medium — Production deployment workflow could consume quota on every main push

The production secret-sync workflow previously ran on push to main as well as manual dispatch and then invoked vercel deploy --prod. That could consume the Hobby daily deployment allowance after ordinary merges. The audit branch makes the workflow manual-only and adds release checks that distinguish creator launch code enablement from end-to-end verification and from disabled trading/claim/migration capabilities.

### Medium — Status and whitepaper contradicted the enabled creator launch path

Several status surfaces and the public whitepaper still said pool creation and first buy were disabled, despite MAINNET_CREATOR_LAUNCHES_ENABLED = true. The audit branch updates /api/status, the compatibility status route, the System Status page and the whitepaper. They now say creator launch code is enabled but has not yet passed a successful real-device Mainnet test; swaps, DBC fee claims and DAMM v2 migration remain disabled. The previously recorded status payload also reported a releaseSha that differed from Vercel's deployment metadata commit; the audit branch now prefers VERCEL_GIT_COMMIT_SHA over the public build-variable fallback.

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

These settings are source/configuration review results, not proof that every shared tier exists. The partner-owned Blitz PoolConfig is now independently verified on Mainnet at `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; Titan remains pending. Both fixed Mainnet config constants intentionally remain empty because runtime discovery locates and validates partner-owned accounts by fee-claimer and quote mint. Actual account owner, discriminator and decoded fields must still be verified on-chain.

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

- Titan's shared partner-owned Mainnet PoolConfig has not been initialized. It must be discovered, simulated, quoted and approved separately from Blitz.
- A successful real-device creator Mainnet launch has not yet been recorded, even though creator-owned config and atomic pool-plus-first-buy launch code is enabled.
- A full real-device Trust Wallet test of the Titan approval path is still outstanding. Blitz's partner transaction did succeed and is finalized; do not ask the partner to sign it again.
- DAMM v2 position NFTs, escrow accounts, balances and permanent-lock conditions have not been independently decoded and verified on Mainnet.
- Meteora's deployed on-chain programs have not been independently audited. This repository review is not a formal smart-contract audit or penetration test.

## Release decision

**Blitz partner initialization: COMPLETE and read back.** Its Admin setup control must remain disabled, and no second Blitz transaction should be prepared.

**Titan partner initialization: PENDING.** Use only the latest candidate-aware source after the protected Production workflow publishes it. Fresh partner-filtered discovery must run immediately before the quote. A recognized Titan candidate that is unsupported or unreadable must block initialization rather than trigger a duplicate account creation. Review the exact rent, fee, total debit, balance, instruction list and destination before the user's separate wallet approval.

The confirmed Blitz transaction and its account read-back demonstrate the partner PoolConfig path works for that transaction. They do not prove Titan is initialized, do not prove the creator launch path end-to-end, and do not enable swaps, fee claims or DAMM v2 migration.
