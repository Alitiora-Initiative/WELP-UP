# WELP UP Production Readiness

## Current deployment intent

WELP UP is a Meteora DBC launchpad interface. Stage 1 is pinned to Devnet. The release currently supports pool discovery, token detail reads, creator metadata preparation, fee telemetry, wallet portfolio reads and service status.

## Required environment

| Variable | Use | Exposure |
|---|---|---|
| `HELIUS_RPC_URL` | Optional server RPC endpoint for the active cluster | Server only |
| `HELIUS_API_KEY` | Helius server RPC/DAS access | Server only |
| `PINATA_JWT` | Authorize metadata JSON and signed image upload URLs | Server only |

The browser wallet provider uses the public RPC for `ACTIVE_CLUSTER`. Never prefix a Helius key with `NEXT_PUBLIC_`. Helius and Pinata credentials remain server-side.

## Read-service checks

- Devnet may use the public Solana Devnet RPC fallback when no Helius credential is configured; `/api/status` must label that fallback accurately.
- Mainnet server-side RPC requires the existing `HELIUS_API_KEY` or `HELIUS_RPC_URL` secret in Vercel Production. A Devnet public fallback is not a Mainnet credential.
- Helius request-rate limits are separate from monthly credits; detail-route RPC calls must remain paced and cached.
- PoolConfig owner, discriminator and read-profile fields must pass validation.
- Pinata must be configured before metadata uploads are available; a missing `PINATA_JWT` must be shown as a blocker rather than a successful check.
- SOL/USD values remain unavailable when no valid liquid WSOL pair is returned.
- Token authorities and DAMM v2 position/lock details remain unknown when their accounts cannot be decoded.

## Deployment checklist

1. Run lint, typecheck, launchpad tests and production build.
2. Run secret scanning and production dependency security audit.
3. Verify the Vercel preview uses the intended cluster and environment values.
4. Confirm discovery and token details show only real configured DBC pools.
5. Confirm metadata upload works without exposing the Pinata JWT.
6. Confirm every transaction action remains absent/disabled until its release gates pass.
7. Confirm documentation and safety disclosures match the deployed code.

