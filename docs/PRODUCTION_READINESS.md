# WELP UP Production Readiness

**Audit date:** 17 December 2026  
**Production release verified:** 17 December 2026, 09:11 UTC / 12:11 EAT

## Current release state

- **Source SHA:** `5f336e198e9aed6ff514a96e3f5b8b5d9130def7`.
- **Vercel Production deployment:** `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` (`welp-3j5pw8eg0-jolse.vercel.app`), READY.
- **Production alias:** `welpup.fun` points to that deployment.
- **Protected workflow:** [run #30 — 50011563798](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50011563798), conclusion success. Deployment and final Mainnet pool-feed smoke checks both completed.
- **Main CI:** [run 50007332987](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50007332987), conclusion success, including lint, typecheck, regression tests, production build, dependency audit and secret scanning.

The protected Production workflow synced the existing Helius RPC and Pinata Production credentials, passed the Helius Mainnet health check, deployed the exact `main` SHA, assigned `welpup.fun` and checked the live release.

### Production API verification

- `GET /api/status` at 17 December 2026 09:47 UTC: HTTP 200; `releaseSha` exactly matches `5f336e198e9aed6ff514a96e3f5b8b5d9130def7`; cluster `mainnet-beta`; shared partner configs 2 of 2, live-verified and immutable; creator launch code enabled but a successful real-device Mainnet creator launch is not recorded; swaps, DBC fee claims and DAMM v2 migration remain disabled.
- `GET /api/pools` at 09:51 UTC: HTTP 200; state `operational`; Helius cursor pagination complete; `scanErrors: []`; Blitz and Titan partner configs ready; zero real token pools discovered; `truncated: false`. The directory must show a genuine empty state, not sample coins.
- Helius integration in the verified Production deployment: server-side Helius RPC powers pool discovery and the partner Admin relay. Creator-owned browser launch transactions in this deployment still use the official public Solana Mainnet RPC; this feature-branch source is not live until the protected release workflow deploys it. The current source bundle adds the same-origin creator RPC preparation/read/simulation/confirmation path and a narrow `sendTransaction` relay that accepts only fully signed legacy transactions matching the exact WELP SDK creator instruction policy. The connected wallet still performs signing; the server neither signs nor modifies transaction bytes. It verifies all required signatures, exact transaction shape, confirmed preflight and bounded retry settings, then forwards through the existing server-only Helius credential. The route continues to reject raw-send, airdrop and every other write method. The browser verifies that the returned signature matches the signed transaction and checks the exact signature after an uncertain response instead of automatically replaying it. No Helius credential is sent to the browser. The active Vercel WAF rule limits only `POST /api/creator-launch/rpc` to 120 requests per source IP per 60 seconds. No new secret is required.
- Runtime logs for deployment `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` contained no error or fatal entries in the checked 30-minute window.
- The served main stylesheet contains the final high-specificity navigation override: the label alone receives lime text glow while the row and icon remain neutral.

### Rendered-route and accessibility audit

At 17 December 2026, 12:51 EAT / 09:51 UTC, the Production HTML audit covered `/`, `/coins`, `/trade`, `/launch`, `/portfolio`, `/rewards`, `/system-status`, `/docs`, `/safety`, `/whitepaper`, `/privacy`, `/terms`, `/devnet-evidence`, `/liquidity` and `/pool-stages`. All 15 returned HTTP 200 and exactly one H1. The check found no duplicate element IDs, images missing an `alt` attribute, unlabeled visible form controls, unnamed buttons or empty links. Route-specific titles, descriptions and canonical URLs are present on the audited public routes; the Trade search field exposes its accessible name.

These are server-rendered HTML, API and served-CSS checks. They are not a browser screenshot, computed-style audit across viewport widths, mobile-device, keyboard-only or wallet-browser certification. Those interaction and device checks remain open.

### Partner PoolConfig receipts

**Blitz** — PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; signature `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`; finalized 16 December 2026 at 19:46:56 UTC (22:46:56 EAT).

**Titan** — PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`; signature `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`; finalized 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT).

Each recorded partner initialization debit was 0.0030382 SOL (0.0030282 SOL rent plus 0.0000100 SOL network fee). Both shared partner configurations are finalized and must never be initialized again. Creator-owned PoolConfig creation is a separate creator launch flow.

### Current UI follow-up — PR #133

PR #131's responsive drawer, 980px breakpoint, inert closed drawer, focus containment and scroll locking are in Production from workflow #29. Further CSS cascade inspection found older `!important` theme rules that defeat the first label-only hover override. PR #133 merged into `main` as `b61673d979255d5e2179344be0b247e1ee4f9bda` after CI run `50006654807` passed. It fixes the final cascade so only the text glows lime, keeps the logo and icon neutral, and removes the active icon's green background. It also adds route-specific SEO metadata, an accessible Trade search and regression tests for the final CSS override. These changes are merged but are not part of deployment `dpl_4YRnhC5h6QTyJhd85nGQfDhiX84C`; the next protected Production workflow must publish the new `main` SHA and pass smoke checks.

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
- The creator-selected anti-sniper schedule starts at 99%, lasts 1–5 minutes, supports linear or exponential decay, and enforces a selected terminal-fee cap from 1% to 5%. The actual SDK-derived terminal fee must remain within the selected cap. The config enables Meteora's minimum-fee first-swap exception only for the creator's atomic `createPoolWithFirstBuy` transaction without a referral account; subsequent swaps follow the normal 99% decay schedule.
- The builder derives and checks the tier's quote-reserve threshold. Blitz is 14.617236932 SOL; Titan is 30.995538807 SOL. These are reserve thresholds, not graduation FDVs.
- The browser checks the Mainnet genesis hash, finds an exact existing profile, simulates the transaction and obtains live rent, transaction-fee and wallet-balance values before the wallet approval prompt.
- The temporary PoolConfig keypair exists in browser memory only. The partner wallet is the fee claimer, payer and leftover receiver. WELP does not collect the wallet's private key.
- The separate 0.01 SOL pool-creation fee is not charged by PoolConfig initialization. It is charged when a creator later creates a token pool.
- The partner Admin `/api/mainnet-config/rpc` proxy remains unchanged, same-origin and limited to the SDK-built partner `create_config2` instruction with the fixed compute limit and exact reviewed accounts. It does not accept creator transactions. Creator requests use a separate `/api/creator-launch/rpc` endpoint.

## Creator-launch RPC boundary (current source; bundle awaiting merge and protected Production deployment)

The behavior below describes merged PRs #138 and #141 plus the fail-closed and transaction-privilege hardening proposed in PR #142. The verified Production deployment above still runs the previous creator-RPC path until the protected release workflow deploys a reviewed merge.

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
8. Confirm creator Mainnet launch code is enabled and independently verify a successful real-device launch before declaring it production-proven. Confirm Mainnet swaps, DBC fee claims and DAMM v2 migration submission remain disabled.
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

This successful Devnet migration does not alter the Mainnet release checklist. Mainnet creator-launch end-to-end proof is still pending on a real device, and Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled. Keep the protected Production workflow's checks requiring `tradingEnabled === false` and no creator Mainnet end-to-end proof until the corresponding independent gates have actually passed.
