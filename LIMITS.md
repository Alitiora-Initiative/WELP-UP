# WELP UP — Current Capabilities and Limits

This document describes the current Meteora DBC launchpad release. It is not a promise that a future transaction feature is available.

## Latest production check — 28 December 2026

The protected Production workflow [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006) deployed SHA `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5` to READY Vercel deployment `dpl_FLXuVDPzkLtX8qrRZ4SUDkRJ1Cy5`. Live `/api/status` returned HTTP 200. At the final check `/api/pools` returned HTTP 200, `state=operational`, one verified pool, complete cursor pagination/config discovery and no scan errors. A prior request hit a Helius rate limit, returned an explicit 503 and failed closed; a later retry recovered. See [current production verification](docs/CURRENT_PRODUCTION_STATUS_2026-12-28.md).

## Pending source update — not yet live in Production

The branch `fix/mainnet-fee-claims-accounting` adds the configured WELP partner wallet's DBC trading-fee claim path across fully discovered, verified and non-migrated WELP pools. It also verifies the matching Meteora claim event, reconciles the SOL receipt, forces an uncached post-claim scan and hides fee totals/claim actions when that scan is incomplete. The last verified Production deployment above still has general partner DBC claims restricted to the one-pool pilot. Do not describe the expanded partner claim scope as live until the branch is reviewed, merged and the protected Production workflow verifies the exact release SHA.

## Available now

- Discover configured Meteora DBC pools from Solana RPC.
- Search and filter the discovered pool set.
- Inspect pool reserves, on-chain spot price, quote-reserve progress and migration state.
- Inspect parsed swap history, mint/freeze authority state and largest token accounts where returned by RPC.
- Prepare creator metadata and upload public image/JSON files to IPFS through Pinata.
- The shared Blitz and Titan Mainnet PoolConfigs are already initialized; their `/admin` setup controls are permanently disabled. Their receipts are historical platform costs, not new creator charges.
- Create or exactly reuse a creator-owned immutable PoolConfig, then create a Meteora DBC pool with an atomic first buy from `/launch`; both transactions have separate live cost quotes and explicit wallet approvals. A positive creator-selected initial-buy SOL amount is required and remains bundled with pool creation; there is no pool-only/no-buy launch path.
- The 99% opening anti-sniper schedule supports 1–5 minutes of linear or exponential decay and a creator-selected ending-fee cap from 1% to 5%.
- Use Mainnet DBC buy/sell on verified, non-graduated WELP pools through `/trade`; each side obtains a fresh quote, simulates the exact transaction, requires the connected wallet's explicit approval and verifies the confirmed balance change. The successful 18 December 2026 Trust Wallet receipt independently verifies the atomic create-plus-first-buy path and records +133.996229 WLP received for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj` (transaction `2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE`); it is not a standalone follow-up buy/sell receipt.
- View the passed Blitz and Titan operator-run test records, clearly labelled `DEVNET · TEST ONLY`.
- View the completed funded Blitz Devnet-to-DAMM v2 migration record, including the resulting pool and two position lock-field read-backs. This certifies one Devnet test pool only.
- Read creator, partner and protocol fee accumulators from DBC PoolState.
- Claim eligible DBC trading fees as the original on-chain creator of a verified, non-migrated WELP pool, subject to live verification, exact SDK transaction simulation and wallet approval. The review branch also enables WELP partner DBC trading-fee claims for the configured platform wallet across verified, non-migrated WELP pools; this partner expansion is not live in Production until release. Separately, WELP pool-creation-fee claims are enabled for the configured platform wallet across verified WELP pools; the WELP share is 0.009 SOL per eligible 0.01 SOL fee and is manually claimed only after simulation and wallet approval.
- Read connected-wallet SOL and configured DBC token holdings.
- Use the WELP trading terminal for quote-first Mainnet DBC buys and sells on verified non-graduated WELP pools. Graduated pools are rejected by the DBC route.
- Inspect the health/configuration checks on the system-status page.

## External market context now available

- Read-only secondary market cards for verified WELP mints: Jupiter Price API v3, DEX Screener's official token-pairs API and GeckoTerminal pool discovery/OHLCV. Each provider is separately labelled; the on-chain DBC chart and pool state remain authoritative for WELP curve activity. See `docs/MARKET_DATA_AGGREGATION.md`.
- Stryke is not queried in this release. The exact Solana OHLCV endpoint and server-side API key must be validated before connection.

## Not enabled

- Global partner DBC trading-fee claims are not yet live in the last verified Production deployment; the review branch adds them for the configured WELP wallet across verified, non-migrated pools. The separate platform pool-creation-fee claim and original-creator DBC claim paths are already in Production. No automatic claim or server signing occurs.
- WELP-managed Mainnet DAMM v2 migration submission and integrated post-migration position-fee claims. WELP DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. This is configuration, not proof of a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard row does not establish automatic migration. Other conditional keeper rules have not been verified for these pools. WELP-managed manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md. The successful Devnet Blitz migration is not Mainnet position proof.
- Mainnet DAMM v2 migration submission from the WELP application/workflow; this does not disable Meteora's independent keeper or the on-chain DAMM v2 destination.
- Any Mainnet permanent-LP-lock claim: only the tested Blitz Devnet pool currently has recorded two-position permanent-lock fields, with zero unlocked and zero vested liquidity.
- DAMM v2 swaps for graduated pools and Jupiter routing fallback. Each requires its own venue integration and transaction proof.

## Data and safety limits

- External price and OHLCV data is aggregator context, not an on-chain oracle or a swap quote. Jupiter last-trade price, the selected DEX Screener pair and the GeckoTerminal top-reserve pool can differ by methodology and venue. A missing/filtered source remains unavailable; no synthetic candles are generated.

- Mainnet RPC prefers an active-cluster Helius endpoint. If the shared public RPC returns HTTP 429, requests back off using Retry-After and the UI preserves the last verified data. Helius credentials remain server-side.
- A pool is displayed only when its on-chain account owner, discriminator, layout and configured PoolConfig association pass validation.
- Pool discovery uses Helius cursor-paginated `getProgramAccountsV2` pages and the `/coins` directory renders 24 verified cards per page. RPC failures must remain explicit; never infer that a coin does not exist from a partial or unavailable scan.
- Token display metadata is provider data and may be absent or stale. For the exact passed Blitz/Titan Devnet test pools, names and symbols may fall back to the matching certification record; all other unknown labels remain unavailable. On-chain mint and pool accounts remain authoritative for chain state.
- SOL/USD is a reference value from a public WSOL pair. If no acceptable pair is returned, USD values stay unavailable.
- Total-supply valuation is FDV, not circulating market capitalization.
- Parsed trade history is limited by available signatures and parsed transaction responses. No synthetic candles or fills are generated.
- Largest token accounts are not necessarily unique beneficial owners.
- Mint/freeze authority status remains unknown when the mint account cannot be read or decoded.
- DBC migration state alone does not verify DAMM v2 position ownership or a permanent LP lock. The one successful Blitz Devnet migration has separate position-field evidence; no equivalent Titan or Mainnet evidence is recorded.
- Pinata metadata publication creates public IPFS content. Do not include private information in names, descriptions, images or social links.

## Wallet and operator boundaries

WELP does not request or store user seed phrases or private keys. Helius and Pinata credentials are server-side. A connected wallet is not a delegated signer for background actions. Operator scripts must not silently submit a transaction or treat a read-only scan as claim approval.

Digital assets are risky. Verify the network, token mint, pool account and transaction details independently.
