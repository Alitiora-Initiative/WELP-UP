# WELP UP Production Readiness

**Audit date:** 16 December 2026

## Current release state

The source tree on `main` is pinned to Solana Mainnet (`ACTIVE_CLUSTER = mainnet-beta`). The latest Production deployment verified during this audit is `dpl_5L8R6HX17ZUSXuyF78sQKn7PqskV`, commit `09764101e6a9d5c2a13cd5a8603c683319b2da77` (`READY`), with `welpup.fun` attached as a Production alias.

The live `/api/status` endpoint returned HTTP 200 on 16 December 2026 and reported:
- `cluster: mainnet-beta`, `mainnetEnabled: false`, and `mainnetConfigInitializationEnabled: true`;
- the previously recorded `releaseSha` value was `990cd49ed3d103293e64976941e0ff929c332e70`, which did not match the latest Vercel deployment metadata commit `09764101e6a9d5c2a13cd5a8603c683319b2da77`; the audit branch makes `VERCEL_GIT_COMMIT_SHA` authoritative over the public build-variable fallback;
- Blitz and Titan both `not_configured`, with empty addresses and `verifiedConfigCount: 0`;
- Production Helius and Pinata credentials detected server-side;
- creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launch code enabled; a successful real-device Mainnet launch is not yet verified;
- Mainnet swaps, DBC fee claims and DAMM v2 migration submission remain disabled;
- DAMM v2 migration and LP lock not submitted or verified.

A GET request to `/api/mainnet-config/rpc` returned HTTP 405 with `x-matched-path: /api/mainnet-config/rpc`. This confirms that the POST-only route exists; it is not a JSON-RPC POST policy test. PR #105 deployed the strict `create_config2`-only validator. The remaining Admin blocker is the reported send-stage temporary PoolConfig signature rejection; the audit follow-up changes the signature verifier and adds precise diagnostics.

**Blitz is already initialized and must not be initialized again.** Its finalized PoolConfig account is `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; the actual 0.0030382 SOL debit is recorded in the partner Admin expense disclosure. Titan is the only shared partner config still pending. Before Titan approval, verify the release SHA, on-chain discovery, exact instruction allowlist, live rent/fee quote, partner-wallet match and post-confirmation read-back. Candidate previews do not contain Production-only Helius or Pinata credentials and must not be promoted as substitutes for a Production build.

Vercel Hobby has a daily Production deployment allowance. Do not probe the quota by repeatedly deploying. The Production release workflow is manual-only and requires the explicit `confirm_production_deploy` input; run it once, after CI, release-SHA review, secret checks, a quota check and explicit operator approval are complete. A `READY` deployment proves the build and alias assignment, not successful wallet signing or on-chain transaction execution.

The release is ready for a controlled Production deployment only after the latest PR head has green CI, the Vercel daily allowance is available, the deployed SHA matches the reviewed source, and the same-origin RPC route passes POST smoke checks. A real-device retry must then confirm that both temporary config and partner signatures survive the Trust Wallet approval path.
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
6. Confirm partner-filtered `getProgramAccounts`, account-size/rent quote, fee quote, simulation and read-back all work before any wallet approval.
7. Test Trust Wallet mobile handoff and the exact partner address on a real device. Connection approval and transaction approval must remain separate.
8. Confirm creator Mainnet launch code is enabled and independently verify a successful real-device launch before declaring it production-proven. Confirm Mainnet swaps, DBC fee claims and DAMM v2 migration submission remain disabled.
9. Record the previous Production deployment as rollback target and retain its commit SHA.

## Residual review items

- The RPC proxy's in-memory, per-instance IP rate limiter is a best-effort guard, not a globally coordinated quota. Keep the method allowlist and signed-transaction checks as the primary controls; add Vercel Firewall/WAF rate limits if traffic requires it.
- This repository review is not an independent audit of Meteora's deployed on-chain program or a formal penetration test.
- The intended 50/50 partner/creator DAMM v2 LP allocation is a configuration target. Do not claim LP tokens are locked until the migrated position and escrow accounts, amounts and unlock conditions have been decoded from Mainnet.
