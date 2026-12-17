# WELP UP Production Readiness

**Audit date:** 17 December 2026

## Current release state

Current `main`: `0b102c6b9ae6e1413afa57eb99d24fab91f980bb` includes PR #125 (Creator Studio redesign), PR #126 (release documentation), PR #127 (removes the unused Helius webhook receiver and secret gate) and PR #129 (bounded retry for transient Helius `-32004` block-unavailable read errors). Main CI run `49998405142` passed, including lint, TypeScript, all regression tests, production build, dependency audit and secret scanning. The protected production workflow now requires only the existing Helius RPC and Pinata credentials.

Current Vercel Production deployment: `dpl_6FPgHDPt3ZJtinkScJpow6cswBES` (`welp-87m06q15o-jolse.vercel.app`), READY and aliased to `welpup.fun`, source SHA `1f0ae28aa86dc0ef7a9edac34830a7ca523bd557`. This live deployment is behind current `main`; it does not include the Creator Studio redesign in PR #125 or the alias-retry production workflow changes from PR #122.

Live production checks recorded for 17 December 2026:
- `GET /api/status`: HTTP 200; Mainnet; 2 of 2 shared partner Blitz/Titan configs verified and immutable; Helius RPC and Pinata configured.
- `GET /api/pools`: last rechecked at 17 December 2026 07:12 UTC, HTTP 200; `state: operational`; complete Helius pagination; `scanErrors: []`; both Blitz and Titan summaries are partner-owned and ready. A transient HTTP 502 containing Helius JSON-RPC `-32004: Block not available for slot` was observed shortly beforehand and recovered on the next request. PR #129 adds bounded retries for this specific read-only RPC response; that code is merged and CI-green but is not yet deployed.
- The homepage partner-config display and pool-discovery fix from PR #118 are live.
- Mainnet creator-launch code remains enabled but real-device end-to-end verification is pending; swaps, DBC fee claims and DAMM v2 migration remain disabled.

Protected Production workflow #27 (run `49991014334`) built and deployed the old checked-out SHA `1f0ae28aa86dc0ef7a9edac34830a7ca523bd557` and assigned it to `welpup.fun`. Its final smoke step failed the exact release-SHA assertion: the status endpoint returned `c9041d3194d1248c1c36639794cc2c86d4569938` while the workflow expected `1f0ae...`. The deployment itself reached READY; the workflow is correctly treated as failed because the smoke assertion did not pass. PR #122 subsequently added bounded alias-convergence polling (15 checks with 4-second intervals) and Mainnet pool-feed checks. The next deployment must be dispatched after current `main` is ready and must pass all smoke predicates before this release is called healthy.

PR #122 adds bounded release polling and production assertions; PR #125 redesigns the Creator Studio launch profiles and adds the live draft coin preview; PR #126 refreshes release documentation; and PR #127 removes the unused webhook receiver and its secret requirement. WELP-UP continues using Helius RPC directly for cursor-based on-chain discovery. These newer changes are not included in the current Production alias.

WELP-UP uses the existing server-side `HELIUS_API_KEY` to query Helius Mainnet RPC directly. The app does not require a Helius webhook, a webhook receiver endpoint, a separate webhook authentication token or Helius Dashboard webhook registration. Pool discovery remains based on complete, cursor-paginated on-chain RPC reads.

Neither partner PoolConfig should be initialized again. No wallet transaction, additional SOL, trade, fee claim or migration is part of these software changes.

Earlier Production API snapshot:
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
- The Mainnet RPC proxy is same-origin and must relay only the SDK-built `create_config2` instruction with the fixed compute limit and exact reviewed accounts. It is not a general transaction relay.

## Read-service checks

- Mainnet RPC must be HTTPS and resolve to the Helius Mainnet endpoint or the official Solana Mainnet RPC fallback.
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

- The RPC proxy's in-memory, per-instance IP rate limiter is a best-effort guard, not a globally coordinated quota. Keep the method allowlist and signed-transaction checks as the primary controls; add Vercel Firewall/WAF rate limits if traffic requires it.
- This repository review is not an independent audit of Meteora's deployed on-chain program or a formal penetration test.
- The intended 50/50 partner/creator DAMM v2 LP allocation is a configuration target. Do not claim LP tokens are locked until the migrated position and escrow accounts, amounts and unlock conditions have been decoded from Mainnet.
