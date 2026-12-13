# WELP UP — Stage 1 operational limits

**Stage:** Meteora DBC + DAMM v2 · **Active cluster:** Devnet

This document describes implemented transaction paths and the external evidence still required for full certification. Source code, a successful simulation or a local test is not proof that a live transaction succeeded.

## Public configuration

- `ACTIVE_CLUSTER` is fixed to `devnet`.
- `PARTNER_FEE_CLAIMER` is the public address `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` are intentionally empty until the matching Meteora DBC PoolConfig is created and verified on that cluster.
- No DBC pool is listed until the configured account's Meteora program ownership, discriminator, layout and requested fields pass validation.
- Only the existing `HELIUS_RPC_URL`, `HELIUS_API_KEY` and `PINATA_JWT` variables are used. No new secrets or `PARTNER_PRIVATE_KEY` are required.

## On-chain data semantics

- Pool discovery uses Meteora DBC program accounts filtered by the active PoolConfig.
- Reserves and fee accumulators are decoded from live PoolState accounts.
- Spot price is calculated from Q64.64 square-root price using integer arithmetic.
- Total supply times spot price is fully diluted valuation (FDV), not circulating market capitalization.
- Graduation progress is quote reserve divided by the actual PoolConfig migration threshold.
- Successful swaps are parsed from confirmed transactions and reconciled against vault token-balance deltas. Candles are derived from those swaps; no trade or candle is fabricated.
- Missing token metadata, RPC data or holder-owner information remains explicitly unavailable.

## Metadata upload

- The creator studio accepts PNG, JPEG, WEBP or GIF images up to 5 MB, plus token name, symbol, description and optional HTTPS links.
- It requests a short-lived Pinata signed upload URL, uploads image bytes from the browser, then pins the metadata JSON with the existing server-side `PINATA_JWT`.
- Metadata pinning does not create a token mint or DBC pool.

## Transaction paths

- **Create + atomic first buy:** Meteora DBC SDK `createPoolWithFirstBuy`.
- **Curve swaps:** Meteora DBC `swapQuote2` and `swap2`.
- **Graduated swaps:** derive/verify the migrated DAMM v2 pool, then use the DAMM v2 SDK exact-in quote/swap path.
- **Fee claims:** creator claim requires the pool creator; partner claim requires the on-chain PoolConfig fee claimer.
- **Migration:** use Meteora's DBC `migrateToDammV2` builder only when the live quote reserve meets the configured threshold.
- Every write is built and simulated before the connected Wallet Standard or Trust Wallet provider is asked to sign. Success is shown only after confirmation and account read-back.
- No server-side key is used. Ephemeral mint/config/position keypairs remain in memory and their secret bytes are cleared after use.

A blank `DEVNET_DBC_CONFIG` currently prevents the launch and curve trade UI from preparing user transactions. This is a deliberate configuration safeguard until the live Devnet PoolConfig E2E has succeeded. This does not describe the code as permanently disabled: transaction builders and wallet approval paths are implemented, but a verified cluster config is required.

## Mainnet initialization budget

The Rewards admin card is visible only while `MAINNET_DBC_CONFIG` is empty and the connected wallet exactly matches `PARTNER_FEE_CLAIMER`. It builds and simulates the reusable Mainnet `createConfig2` transaction and reads the exact rent/fee estimate before opening the wallet prompt. Planning reserve: approximately 0.008185 SOL account rent + 0.005 SOL gas buffer = 0.013185 SOL, with an approximate US$0.86 budget including headroom. Actual fees and rent may vary.

## DAMM v2 lock verification

A DBC migrated flag is not proof of locked liquidity. WELP decodes DAMM v2 Position accounts, checks positive permanent-locked liquidity and zero unlocked/vested liquidity, then verifies the canonical position-NFT custody account. Missing or incomplete evidence remains **unverified**.

## Certification still outstanding

The live Devnet lifecycle has not been certified until it creates/reads the actual PoolConfig, launches a real test mint with atomic first buy, performs later buy/sell swaps, verifies list/detail/candle APIs, claims creator and partner fees with measured balance increases, and checks migration readiness. Migration is submitted only if the live threshold is reached. Faucet/RPC failures must be reported verbatim; no synthetic address or transaction signature is acceptable.