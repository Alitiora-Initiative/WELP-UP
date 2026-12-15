# WELP UP Production Readiness

**Audit date:** 15 December 2026

## Current release state

The source tree on `main` is pinned to Solana Mainnet (`ACTIVE_CLUSTER = mainnet-beta`). The release exposes Mainnet read-only telemetry and a partner-wallet-only initializer for the immutable Blitz and Titan Meteora DBC PoolConfig accounts.

The initializer is not a token launcher. Mainnet token creation, trading-pool creation, swaps, DBC trading-fee claims and DAMM v2 migration submission remain disabled.

**Production deployment blocker observed during this audit:** GitHub `main` was at commit `c24fbeeaf08042a75913ee53c9ed603b3515919d`, while the Vercel Production deployment aliased to `welpup.fun` was still at `a8d448928c213abc4d0b04f1c2ac12dc66fc1da3`. The newer commit contains `POST /api/mainnet-config/rpc`; the live production probe supplied for this audit returned a 404 HTML page for that path. The deploy workflow could not promote the new commit because the Vercel Hobby daily deployment quota had been reached. Do not prepare or approve a Mainnet PoolConfig transaction on the old production build.

The release is ready for a controlled deployment only after the deployed SHA matches the reviewed main commit and the same-origin RPC route passes the production smoke checks below.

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
- The creator-selected anti-sniper schedule starts at 99%, lasts 1–5 minutes, supports linear or exponential decay, and enforces a selected terminal-fee cap from 1% to 15%. The actual SDK-derived terminal fee must remain within the selected cap.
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
8. Confirm Mainnet launch, pool creation, swaps, fee claims and migration submission remain disabled.
9. Record the previous Production deployment as rollback target and retain its commit SHA.

## Residual review items

- The RPC proxy's in-memory, per-instance IP rate limiter is a best-effort guard, not a globally coordinated quota. Keep the method allowlist and signed-transaction checks as the primary controls; add Vercel Firewall/WAF rate limits if traffic requires it.
- This repository review is not an independent audit of Meteora's deployed on-chain program or a formal penetration test.
- The intended 50/50 partner/creator DAMM v2 LP allocation is a configuration target. Do not claim LP tokens are locked until the migrated position and escrow accounts, amounts and unlock conditions have been decoded from Mainnet.
