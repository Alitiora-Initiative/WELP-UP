# WELP UP Production Readiness

## Current deployment intent

WELP UP is a Meteora DBC launchpad interface. Stage 1 is pinned to Devnet. The release currently supports pool discovery, token detail reads, creator metadata preparation, fee telemetry, wallet portfolio reads and service status.

## Required environment

| Variable | Use | Exposure |
|---|---|---|
| `HELIUS_RPC_URL` | Optional server RPC endpoint for the active cluster | Server only |
| `HELIUS_API_KEY` | Helius server RPC/DAS access | Server only |
| `PINATA_JWT` | Authorize metadata JSON and signed image upload URLs | Server only |

The browser wallet provider uses the public RPC for `ACTIVE_CLUSTER`. Never prefix a Helius key with `NEXT_PUBLIC_`. No database, AI provider, Webacy, Jupiter referral or vault signer credential is required by this launchpad.

## Read-service checks

- Helius RPC must respond to the expected account and transaction reads.
- PoolConfig owner, discriminator and read-profile fields must pass validation.
- Pinata must be configured before metadata uploads are available.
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

## Not part of this product

The repository intentionally excludes the former AI analyst, market scoring, autonomous agents, vault custody scaffold, generic Jupiter swap desk, Webacy risk console and custom WELP Anchor token/treasury programs. Do not configure credentials or deploy code for those retired surfaces.
