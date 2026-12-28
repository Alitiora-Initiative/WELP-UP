# WELP UP Production Readiness


**Latest Production baseline:** 28 December 2026  
**Deployed Production SHA:** `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5`  
**Vercel deployment:** `dpl_FLXuVDPzkLtX8qrRZ4SUDkRJ1Cy5` — READY, alias `welpup.fun`, source branch `main`.  
**Protected workflow:** [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006) — completed successfully.

## Production baseline observed — 28 December 2026

The protected workflow deployed the exact source SHA shown above. At the time of the final smoke check, live `/api/status` returned HTTP 200 and live `/api/pools` returned HTTP 200 with `state=operational`, one verified pool, complete cursor pagination/config discovery and no scan errors. An earlier request returned HTTP 503 when Helius rate-limited an RPC operation; the endpoint correctly failed closed and a later retry recovered.

**Enabled at this deployed baseline:** verified, non-graduated DBC buys and sells; original-creator DBC trading-fee claims on verified non-migrated pools; separate WELP platform pool-creation-fee claims for the configured platform wallet across verified pools (manual only); creator launches enabled in code, with one real Trust Wallet launch/atomic-first-buy receipt.

**Partner trading-claim baseline:** general WELP partner DBC trading-fee claims were globally disabled except for the exact one-pool admin pilot at this snapshot. A reviewed source branch now enables partner trading-fee claims across verified, non-migrated WELP pools for the configured wallet and retires the pilot; that change is pending CI, merge and a separately approved protected Production release.

**Still gated:** WELP-managed Mainnet DAMM v2 migration submission, integrated DAMM v2 position-fee claims and graduated-pool swaps. The configured 50/50 permanent-lock allocation is not proof of a Mainnet DAMM v2 position or permanent lock.


## Reviewed source update — pending CI and protected Production release

The branch `fix/funds-accounting-freshness-and-exact-costs` expands Mainnet DBC fee claims to the three separate wallet roles: original creator trading fees, configured partner trading fees across verified non-migrated WELP pools, and configured partner pool-creation allocations across verified pools. The former one-pool partner-trading pilot is retired in this source branch.

It also hardens funds reporting and transaction-cost checks: Rewards uses a fresh origin read, hides stale balances and claim actions if the scan is incomplete or fails, and marks aggregate historic fee splits/settled amounts as estimates. Transaction cost quotes now reject incomplete balance arrays and any unexplained lamport difference.

**Not yet Production:** this is a source branch. It must pass CI, merge to `main`, then be published through the protected manual Production workflow after explicit owner approval. Verify the live `/api/status` release SHA and role-specific fee-claim flags after deployment.

See [current production verification](CURRENT_PRODUCTION_STATUS_2026-12-28.md) for endpoint evidence and remaining work.


**Latest Production metadata check:** 26 December 2026  
**Latest application-code SHA checked (PR #210):** `1990e797f6071d8802a9740a66e9a65ac165d9bc`  
**Deployed Production SHA:** `898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a`  
**Vercel deployment:** `dpl_9bntfUMKzyb1cBiZYSe2swmfM1P7` — READY, alias `welpup.fun`, source branch `main`.

## Historical release status — 26 December 2026

Main CI run [51995030023](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51995030023) passed 44/44 project checks and Secret Scanning for the latest application-code baseline `1990e797f6071d8802a9740a66e9a65ac165d9bc` (PR #210). PRs #211, #212 and #213 subsequently updated only audit documentation, the Vercel runbook and regression tests. The latest checked main-branch CI after PR #213, run [51996716929](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51996716929), also passed 44/44 project checks and Secret Scanning.

**Source and Production are different revisions.** The Production alias still serves `898e1f9` (`898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a`). The latest application-code baseline is `1990e797f6071d8802a9740a66e9a65ac165d9bc` (PR #210). Later PRs #211, #212 and #213 updated readiness/security documentation, the Vercel runbook and regression tests; they did not add application-runtime changes beyond that baseline. The exact source and Production SHAs are the release comparison—no moving commit-count estimate is used. None of these source updates have been published. A merge to `main` does not itself deploy the site. Production must be published only through the protected manual workflow after explicit release approval, and the live `/api/status` release SHA must be checked after deployment.

**Latest checked production observations on 26 December 2026:**
- `/api/health`: HTTP 200.
- `/api/status`: HTTP 200; Mainnet, deployed release SHA `898e1f9`, creator launches enabled, verified/non-graduated DBC buys and sells enabled, original-creator DBC fee claims enabled for eligible verified/non-migrated pools, and general partner claims restricted to the exact single-pool Admin pilot.
- `/api/pools`: HTTP 200; operational, one verified pool, complete cursor pagination, no scan errors and no truncated result.
- Vercel runtime-error aggregation: no runtime errors in the preceding 24 hours.
- **SEO/source mismatch:** the live sitemap still lists `/portfolio` and omits `/pool-stages`. Live `/portfolio` and `/rewards` still return `index, follow`, although the current `main` source marks them `noindex, nofollow`. Live `/pool-stages`, `/docs` and `/whitepaper` still emit the root canonical URL instead of their route-specific canonical URLs. Live routes also inherit the homepage Open Graph URL and social text. Current `main` contains the corrected sitemap, no-index rules, route-specific canonicals and route-specific Open Graph/Twitter metadata; all remain pending Production deployment.

**Enabled paths:** creator-owned launches with a live quote, simulation, wallet approval, confirmation and mint/pool read-back; Mainnet DBC buys/sells for verified non-graduated WELP pools; eligible original-creator DBC fee claims.

**Restricted or gated paths:** general WELP partner claims remain restricted to the exact single-pool Admin pilot. WELP-managed DAMM v2 migration submission, integrated DAMM v2 position-fee claims and graduated-pool DBC swaps remain gated. A configured 50/50 permanent-lock allocation is not proof of a migrated Mainnet position NFT or escrow lock. Keeper eligibility for WELP's custom Blitz/Titan quote-reserve thresholds is not established.

The 18 December Trust Wallet creator-launch and atomic-first-buy receipt records +133.996229 WLP. It does not certify standalone follow-up buys/sells, rejection/timeout recovery or compatibility across all wallets and devices.

## Historical merged source follow-up — 20 December 2026

PR #185 merged wallet signature verification, role-specific Mainnet status fields, corrected product copy and pool-blocker de-duplication to `main` at `2f9f66124d85d41624b587a3e28833bcb977adc7`. Its PR CI and post-merge checks passed. This is retained as a historical source snapshot, not the current release status.

## Historical release addendum — 20 December 2026 (superseded)

Historical release verification (20 December 2026, 17:59 UTC): the Production alias pointed to commit `99a5cd0`, superseding the earlier `d46819c` deployment. This is a dated historical check, not the current deployment SHA. The pool feed was operational with 1 pool, complete Helius pagination and no scan errors; its `Welpup.fun` / `WLP` identity and Pinata image were present.

At the time of that historical snapshot, the source policy was role-specific: creator launches and verified, non-graduated DBC buys/sells were enabled; original-creator DBC fee claims were enabled for eligible verified, non-migrated WELP pools; general partner claims were restricted to the one-pool admin pilot; and manual DAMM v2 migration submission and DAMM v2 position-fee claims remained disabled. The first Mainnet creator-launch and atomic-first-buy receipt was recorded on 18 December 2026. That receipt does not certify every wallet/device combination or standalone follow-up buy/sell reliability.

## Remaining verification and account-level work

- Complete standalone buy/sell receipt tests and a controlled Trust Wallet extension/mobile plus at least one other mobile wallet verification matrix.
- Branch-protection settings for `main` could not be independently verified through the available GitHub integration. Do not assume that CODEOWNERS alone requires review; verify the repository's ruleset/branch-protection settings in GitHub owner settings.
- Keep general partner claims, WELP-managed manual DAMM v2 migration submission, integrated position-fee claims and graduated-pool swaps gated until their own authorization, implementation and evidence requirements pass. DBC PoolConfigs already select DAMM v2 and encode 50/50 permanent-lock allocation; automatic keeper eligibility for WELP's custom WSOL thresholds is not established.
- Repeat `/api/health`, `/api/status` and `/api/pools` checks after the next explicitly approved Production deployment, and confirm that the `releaseSha` matches the deployed Git commit.

---

**Audit date:** 18 December 2026 (historical snapshot; see the 20 December audit addendum in `docs/PRODUCTION_AUDIT_2026-12-20.md`)  
**Production release verified:** 18 December 2026, 14:16 UTC / 17:16 EAT

## Historical release state — 18 December 2026

- **Source SHA:** `5c42aba37c5eac58670a61bf69e4305ce74aa41c`.
- **Vercel Production deployment:** `dpl_4AhsKz65zV8PLy1Rz44EaUz1LPut` (`welp-61etsjmli-jolse.vercel.app`), READY.
- **Production alias:** `welpup.fun` points to that deployment.
- **Production release policy:** manual-only through the protected GitHub Actions workflow; the current Vercel deployment is verified READY and `welpup.fun` is assigned.
- **Main CI:** [run 50312797433](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50312797433), conclusion success for the deployed source commit, including lint, typecheck, regression tests, production build, dependency audit and secret scanning.

The live deployment metadata confirms the exact deployed source SHA, `READY` state and `welpup.fun` alias. The public status and pool-feed endpoints were checked separately below.

### Production API verification

- `GET /api/status` at 18 December 2026 14:24 UTC: HTTP 200; `releaseSha` exactly matches `5c42aba37c5eac58670a61bf69e4305ce74aa41c`; cluster `mainnet-beta`; shared partner configs 2 of 2, live-verified and immutable; creator launch code enabled but a successful real-device Mainnet creator launch is not recorded; Mainnet follow-up swaps, DBC fee claims and DAMM v2 migration remain disabled.
- `GET /api/pools` at 18 December 2026 14:33 UTC: HTTP 200; state `operational`; Helius cursor pagination complete; `scanErrors: []`; Blitz and Titan partner configs ready; zero creator token pools discovered; `truncated: false`. The directory shows a genuine empty state, not sample coins.
- Helius integration in the current Mainnet creator launch path: creator quote, simulation, confirmation and signed-transaction relay requests use the same-origin `/api/creator-launch/rpc` route and the existing server-only Helius credential. The route accepts bounded reads and simulation plus a narrowly validated `sendTransaction` carrying a fully signed legacy transaction; it rejects raw-send, airdrop and every other write method. The connected wallet performs every signature. The server verifies the canonical transaction bytes, required signatures, exact WELP SDK instruction shape, confirmed preflight and bounded retries, then forwards without signing or modifying the transaction. The browser verifies the returned signature against the signed transaction and checks that exact signature after an uncertain response rather than automatically replaying it. No Helius credential is sent to the browser. The Vercel WAF rule limits `POST /api/creator-launch/rpc` to 120 requests per source IP per 60 seconds. No new secret is required.
- Runtime logs for deployment `dpl_4AhsKz65zV8PLy1Rz44EaUz1LPut` returned no entries in the checked 15-minute window.
- The deployed Launch page uses the accent-only orange treatment from PR #154: orange is limited to selected labels, outlines, primary actions and focus states; page surfaces, cards and fields remain neutral.

### Rendered-route and accessibility audit

At 17 December 2026, 12:51 EAT / 09:51 UTC, the Production HTML audit covered `/`, `/coins`, `/trade`, `/launch`, `/portfolio`, `/rewards`, `/system-status`, `/docs`, `/safety`, `/whitepaper`, `/privacy`, `/terms`, `/devnet-evidence`, `/liquidity` and `/pool-stages`. All 15 returned HTTP 200 and exactly one H1. The check found no duplicate element IDs, images missing an `alt` attribute, unlabeled visible form controls, unnamed buttons or empty links. Route-specific titles, descriptions and canonical URLs are present on the audited public routes; the Trade search field exposes its accessible name.

These are server-rendered HTML, API and served-CSS checks. They are not a browser screenshot, computed-style audit across viewport widths, mobile-device, keyboard-only or wallet-browser certification. Those interaction and device checks remain open.

### Partner PoolConfig receipts

**Blitz** — PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; signature `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`; finalized 16 December 2026 at 19:46:56 UTC (22:46:56 EAT).

**Titan** — PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`; signature `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`; finalized 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT).

Each recorded partner initialization debit was 0.0030382 SOL (0.0030282 SOL rent plus 0.0000100 SOL network fee). Both shared partner configurations are finalized and must never be initialized again. Creator-owned PoolConfig creation is a separate creator launch flow.

### Latest Launch visual correction — PR #154

PR #154 merged as commit `5c42aba37c5eac58670a61bf69e4305ce74aa41c` and is live in Production deployment `dpl_4AhsKz65zV8PLy1Rz44EaUz1LPut`. It removed the page-wide dark-orange override. The Token Launch page keeps a neutral background, panels, cards and fields; orange is reserved for selected headings, labels, tier outline, primary launch actions and focus indicators. The first-buy preview remains green.

## Deployment policy

WELP-UP uses GitHub Actions for lint, type checking, regression tests, dependency/security checks and production build validation. Git-triggered Vercel deployments remain disabled. A merge is not itself a production release.

Production deployments are kept manual-only to protect the daily Production deployment allowance.

After a reviewed PR is merged, the operator starts the protected manual GitHub workflow `.github/workflows/sync-vercel-production-secrets.yml` from `main` with its explicit confirmation input. It uses the pinned Vercel CLI, deploys once, waits for alias convergence, and checks the exact release SHA plus Mainnet status and pool-feed health. Do not bypass it with an ad-hoc Vercel deployment.

## Historical Production API snapshot (retain as dated evidence)\n\nEarlier Production API snapshot:
- GET /api/status: HTTP 200; cluster: mainnet-beta; releaseSha: 8b84ddf7104fe092ceed08b26719147572de58c3; mainnetConfigInitializationEnabled: true; creatorLaunchesEnabled: true; tradingEnabled: false;
- verifiedConfigCount: 1 in that earlier snapshot; it returned the verified partner-owned Blitz config at HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs. This is historical and predates the Titan receipt below;
- the decoded Blitz profile is 18 SOL initial FDV, 35 SOL graduation FDV, 14.617236932 SOL quote-reserve threshold, 1,000,000,000 tokens and six base decimals;
- Titan was not reflected in that earlier API snapshot; its separately finalized transaction is recorded below;
- Helius and Pinata are configured server-side;
- creator-owned Mainnet launch code is enabled, but a successful creator real-device Mainnet launch has not been verified;
- Mainnet swaps, DBC fee claims and DAMM v2 migration submission remain disabled.

**Blitz is initialized, finalized and closed to repeat setup.** PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; transaction `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`; finalized 16 December 2026 at 19:46:56 UTC (22:46:56 EAT). Actual debit: 0.0030382 SOL (0.0030282 rent + 0.0000100 fee).

**Titan is also initialized, finalized and closed to repeat setup.** PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`; transaction `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`; finalized 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT). Actual debit: 0.0030382 SOL (0.0030282 rent + 0.0000100 fee). Both receipts were supplied from finalized Solana Explorer records and the Admin's confirmed-config display. Never prepare or approve either partner setup again. Combined partner setup debit: 0.0060764 SOL.

Both fixed Mainnet config environment constants intentionally remain empty because runtime discovery verifies partner-owned accounts dynamically. The updated source records both exact addresses and requires live RPC discovery to match the recorded Titan PoolConfig before showing its live-verification state. Admin displays both finalized receipts and disables repeat setup for both tiers. A saved receipt is not a substitute for live RPC verification.

**Partner setup is complete.** Both shared partner-owned PoolConfigs are recorded as finalized. No additional partner setup transaction, cost quote or wallet approval is needed. Both setup controls are permanently disabled; if live RPC cannot verify an exact recorded account, Admin reports verification unavailable while keeping the setup lock in place.

The first successful partner transaction exposed a client-side confirmation bug: the blockhash confirmation waiter expired after Trust Wallet had broadcast the transaction. The returned signature was subsequently found as finalized and the PoolConfig was independently read back. The merged historical-signature recovery fix checks Solana transaction history after blockhash expiry before reporting an unknown outcome; the current Production deployment contains that recovery code. No additional transaction is part of the fix.

The GitHub Production workflow is manual-only and requires `confirm_production_deploy=true`. For each reviewed release, merge only after CI passes, then run the protected workflow from `main` once to deploy that exact SHA. Do not trigger ad-hoc deployments or approve another partner initialization.

## Deployment policy

WELP-UP is developed and reviewed as a GitHub release bundle. The repository's Vercel Ignored Build Step skips all Git-triggered Preview and Production deployments by returning exit code 0. GitHub Actions still performs the production build and release checks. A merge does not trigger an automatic Production deployment under this policy. The GitHub production workflow must be manually dispatched after explicit operator approval and must verify the exact reviewed SHA. The release process must not retry deployments to test quota availability.

## Required environment

| Variable | Use | Exposure |
|---|---|---|
| `HELIUS_API_KEY` | Server-side Helius RPC credential; Mainnet endpoint is derived from this key | Server only |
| `HELIUS_RPC_URL` | Optional cluster-specific server RPC endpoint; Mainnet accepts only a Mainnet Helius URL | Server only |
| `PINATA_JWT` | Authorize metadata JSON pinning and signed image upload URLs | Server only |

Never prefix Helius or Pinata credentials with `NEXT_PUBLIC_`. Never place a wallet secret, seed phrase or private key in application configuration.

## Mainnet PoolConfig initialization

- Both shared partner-owned Blitz and Titan PoolConfigs are already finalized. The Admin setup controls are permanently closed; the partner must never initialize either account again.
- The partner fee-claimer is fixed to `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`; the connected wallet must match exactly on `solana:mainnet`.
- Blitz and Titan are separate immutable PoolConfig accounts. Blitz accepts a positive whole-token supply up to one billion; Titan supply is fixed at one billion. Both accept 6–9 base decimals.
- The creator-selected anti-sniper schedule starts at 99%, lasts 1–5 minutes, supports linear or exponential decay, and enforces a selected terminal-fee cap from 1% to 5%. The actual SDK-derived terminal fee must remain within the selected cap. The config enables Meteora's minimum-fee first-swap exception only for the creator's atomic `createPoolWithFirstBuy` transaction without a referral account; a positive creator-selected initial-buy SOL amount remains required and bundled with pool creation. Subsequent swaps follow the normal 99% decay schedule.
- The builder derives and checks the tier's quote-reserve threshold. Blitz is 14.617236932 SOL; Titan is 30.995538807 SOL. These are reserve thresholds, not graduation FDVs.
- The browser checks the Mainnet genesis hash, finds an exact existing profile, simulates the transaction and obtains live rent, transaction-fee and wallet-balance values before the wallet approval prompt.
- The temporary PoolConfig keypair exists in browser memory only. The partner wallet is the fee claimer, payer and leftover receiver. WELP does not collect the wallet's private key.
- The separate 0.01 SOL pool-creation fee is not charged by PoolConfig initialization. It is charged when a creator later creates a token pool.
- The partner Admin `/api/mainnet-config/rpc` proxy remains unchanged, same-origin and limited to the SDK-built partner `create_config2` instruction with the fixed compute limit and exact reviewed accounts. It does not accept creator transactions. Creator requests use a separate `/api/creator-launch/rpc` endpoint.

## Historical creator-launch RPC blocker — PR #155 (resolved 18 December 2026)

**Superseded warning:** an earlier audit found a Base58 program-ID casing mismatch in the creator-launch simulation validator and advised against Mainnet launches. PR #155 merged on 18 December 2026 at `778ebe096bd6c45b4667c7653dc0ab660f82e057`, correcting the validator to use the canonical configured program ID. A successful Trust Wallet Mainnet creator launch with its atomic first buy was subsequently confirmed on 18 December 2026; the recorded wallet receipt shows +133.996229 WLP. The old “Do not attempt a Mainnet creator launch” warning is no longer a current blocker. This one receipt does not certify every wallet/device combination, standalone follow-up buys/sells, or interruption/recovery paths. The narrow relay controls below remain the required security boundary.

- Creator-owned Mainnet preparation, account reads, fee/rent quotes, blockhash lookups, pre-wallet simulation, confirmation status and post-submit account/transaction read-back use the same-origin `POST /api/creator-launch/rpc` endpoint.
- The route is Mainnet-only, requires a same-origin `Origin` and an explicitly configured server-side Helius Mainnet credential, bounds request bodies to 32 KiB and applies a best-effort per-instance IP rate limit. It fails closed with HTTP 503 rather than silently falling back to the public Mainnet RPC when Helius is not configured. It permits bounded reads and simulations plus one write method: `sendTransaction` with a fully signed legacy transaction. That write must use canonical base64, all required valid signatures, confirmed preflight, `skipPreflight: false` and `maxRetries: 3`; the transaction is then checked against the same creator instruction policy before forwarding. `sendRawTransaction`, `requestAirdrop`, account writes, arbitrary program-account scans and all other methods remain rejected. Simulation and broadcast both accept only the SDK creator `create_config2` transaction or the exact eight-instruction atomic SPL-token pool-initialization plus first-buy bundle. Validation covers the exact creator/fee-claimer accounts, derived DBC pool/vault PDAs, Metaplex metadata PDA, WSOL and creator ATAs, wrapped-SOL transfer amount, helper-instruction order and compiled transaction-wide signer/writable-account sets.
- The creator route explicitly calls `isHeliusCredentialConfigured()` and does not use the generic public Mainnet fallback. If no existing `HELIUS_API_KEY` or valid Mainnet `HELIUS_RPC_URL` is configured, it returns HTTP 503 before forwarding the request. No credential is added to browser bundles or exposed through the route.
- A wallet exposing `signTransaction` returns a fully signed transaction to WELP; WELP verifies its exact message and every required signature before sending the same signed bytes through the Helius-backed same-origin proxy. The server does not sign or alter the transaction. A wallet exposing only `signAndSendTransaction` still submits through its own wallet provider after explicit approval. Both paths use HTTP `getSignatureStatuses` polling and blockhash-expiry checks through the Helius-backed read path. The `signTransaction` path derives the expected fee-payer signature locally, rejects a mismatched RPC signature, and checks that exact signature after a transport error; it never automatically replays an uncertain submission.
- The creator endpoint is a narrow wallet-signed transaction relay, not a server-side signer or general RPC proxy. It accepts only the exact creator PoolConfig or atomic pool-plus-first-buy instruction bundles; arbitrary transactions and all raw account/transaction write methods are denied. The partner Admin `/api/mainnet-config/rpc` remains separately constrained and must not be broadened. The active Vercel Firewall rule `WELP Creator Launch RPC Rate Limit` is limited to `POST /api/creator-launch/rpc`, fixed-window 120 requests per source IP per 60 seconds, with excess requests denied. The function-level limiter remains a secondary per-instance backstop; the WAF is per-IP burst control, not distributed multi-IP abuse protection. Same-origin validation is CSRF friction, not authentication.

## Read-service checks

- General Mainnet read services must use HTTPS and may use the official Solana Mainnet RPC fallback where allowed. The creator-launch proxy is stricter: it requires a valid Helius Mainnet credential and never falls back to the public RPC.
- The browser must never receive a Helius credential.
- PoolConfig owner, discriminator, fee-claimer and all tier-specific fields must pass validation.
- SOL/USD remains unavailable when no valid liquid WSOL pair is returned.
- Token authorities, DAMM v2 LP positions, escrow balances and lock conditions remain unknown until their accounts are independently decoded.

## Production deployment checklist

1. Run clean dependency install, ESLint with zero warnings, TypeScript typecheck, all regression tests and the Next.js production build.
2. Run secret scanning and the production dependency audit.
3. Confirm the Production deployment commit equals the reviewed Git commit.
4. Confirm `GET /api/status` reports the expected cluster and release SHA.
5. Confirm same-origin `POST /api/mainnet-config/rpc` returns JSON-RPC (not a 404 HTML page) for `getGenesisHash`; verify the returned hash is Solana Mainnet.
6. Confirm receipt-address and partner-filtered `getProgramAccountsV2` cursor discovery completes through a null cursor; verify account ownership, profile, account-size/rent quote, fee quote, simulation and read-back before wallet approval.
7. Test Trust Wallet mobile handoff and the exact partner address on a real device. Connection approval and transaction approval must remain separate.
8. Confirm creator Mainnet launches remain enabled behind live quote, simulation, exact wallet-message checks, explicit wallet approval and on-chain read-back. Keep the recorded first-launch receipt separate from broad wallet/device certification. Confirm verified, non-graduated Mainnet DBC buys/sells and eligible original-creator DBC fee claims remain enabled; general WELP partner claims must stay restricted to the exact single-pool Admin pilot; WELP-managed DAMM v2 migration submission and integrated position-fee claims must remain disabled.
9. Record the previous Production deployment as rollback target and retain its commit SHA.

## Residual review items

- The creator-launch route has an active Vercel WAF rate limit of 120 requests per source IP per 60 seconds. The Admin RPC keeps its existing in-memory per-instance limiter. The creator WAF protects against per-IP bursts, not distributed multi-IP abuse; monitor request volume and Helius usage.
- This repository review is not an independent audit of Meteora's deployed on-chain program or a formal penetration test.
- The intended 50/50 partner/creator DAMM v2 LP allocation is a configuration target. Do not claim LP tokens are locked until the migrated position and escrow accounts, amounts and unlock conditions have been decoded from Mainnet.

## Live Devnet migration builder recheck · 17 December 2026
The existing-pool Devnet check completed successfully in GitHub Actions run [#50042653844](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50042653844) at 11:30:55 UTC. It used the existing `DEVNET_TEST_KEYPAIR` secret in process memory and reused the archived Blitz/Titan PoolConfigs and pools. The signer matched the certified payer; the configs and pools were fetched from Devnet and checked against their expected owners, associations, quote mint, migration option, fee option and Meteora SDK threshold.

- **Blitz:** 0.007759872 SOL quote reserve against 14.617236932 SOL required (5 bps progress; reserve shortfall 14.609477060 SOL). The SDK builder returned 2 instructions, including 1 Meteora DBC migration instruction.
- **Titan:** 0.011933242 SOL quote reserve against 30.995538807 SOL required (3 bps progress; reserve shortfall 30.983605565 SOL). The SDK builder returned 2 instructions, including 1 Meteora DBC migration instruction.

Both SDK builder checks passed, but neither pool was at its migration threshold. No PoolConfig or pool was created, no buy/sell/fee claim occurred, and no migration transaction was signed, simulated or submitted. This is not a successful on-chain graduation and does not verify DAMM v2 position NFTs, escrow accounts, LP amounts or lock conditions. The migration and LP-lock release gate therefore remains open.

## Latest Devnet migration proof — 17 December 2026

Funded Devnet workflow [#50061480027](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027) completed the Blitz DBC-to-DAMM v2 migration and read back the resulting pool plus two position accounts. The permanent-lock fields were observed with zero unlocked and zero vested liquidity. The original Blitz pool was already at 14.617236933 SOL against a 14.617236932 SOL threshold, so the run required no additional buy. This is one Devnet Blitz test only; Titan migration and Mainnet migration remain unverified.

This successful Devnet migration does not provide Mainnet position or LP-lock evidence. The Mainnet DBC PoolConfig destination is DAMM v2 and the decoded config carries the 50/50 permanent-lock allocation; Meteora's published 10 SOL WSOL keeper row does not match WELP's custom thresholds, while additional conditional eligibility remains unverified. WELP's own manual migration submission and position-fee claims are separate disabled features. Separately, Mainnet DBC buys/sells and original-creator DBC fee claims are enabled within verified-pool rules, and the first creator launch + atomic first-buy receipt is recorded for 18 December 2026. Broader wallet/device and standalone buy/sell verification remains open. The Production workflow checks require the intended enabled trade/creator-claim flags while keeping global partner claims, Mainnet migration and LP claims gated.


## Current migration-policy correction (20 December 2026)

WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. This is configuration, not proof of a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Other conditional keeper rules have not been verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification. A configured permanent-lock allocation must never be described as a migrated or verified position. The live Mainnet pool feed currently has no migrated WELP pool and therefore no Mainnet position NFTs or escrows to inspect. See `docs/RELEASE_GATES.md` for the authoritative keeper/manual/position evidence boundary.
