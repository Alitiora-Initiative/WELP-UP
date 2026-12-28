# Devnet market data and coin charts

## Network boundary

The Devnet market pages are separate from the Mainnet product:

- Directory: `/devnet/coins`
- Token detail/chart: `/devnet/token/{mint}`
- Directory API: `/api/devnet/pools`
- Token chart API: `/api/devnet/pools/{mint}`

Every server-side read uses `getRpcUrl('devnet')` through the read-only `devnetRpc` boundary. It accepts only Solana Devnet Helius or the official public Devnet endpoint, rejects transaction-submission methods, coalesces duplicate in-flight reads and uses short-lived caching for high-frequency reads. If Helius returns transient backend, IMAX capacity, internal, timeout or rate-limit errors, one bounded fallback read is attempted against the official public Solana Devnet RPC. It never falls back to Mainnet. The directory reports a temporary RPC outage as HTTP 503 with `no-store`, not as a successful zero-coin result; successful verified responses include stale-if-error caching so users may retain the last verified directory during provider downtime. The Devnet pages do not render the Mainnet wallet connection control or call Mainnet pool APIs.

The directory intentionally exposes only the exact Blitz and Titan test pools whose mint, DBC pool and PoolConfig match a passed Devnet lifecycle certification. It does not label arbitrary Devnet tokens as WELP launches. Mainnet `/coins`, `/token/{mint}`, and `/api/pools` remain unchanged.

## Chart source and limits

One-minute OHLC candles are calculated from parsed, confirmed Devnet transactions by comparing the certified pool's base-token and WSOL vault balances. No sample candles, synthetic swaps or invented prices are generated. The API returns an empty candle array when no matching swap transactions can be parsed.

The chart parser reads the DBC virtual-pool address and at most the 40 most recent confirmed signatures, requesting parsed transactions in batches of two to avoid overloading Devnet RPC. If an entire batch cannot be read, the API returns a temporary unavailable state instead of showing an empty chart as if the coin had no trades. Partial history is explicitly labelled as incomplete; no missing candles or prices are synthesized. Titan is currently shown as a live DBC curve while that pool remains active. Blitz has already graduated on Devnet: its chart is explicitly labelled historical DBC history ending at graduation. Post-graduation DAMM v2 swaps are not included until a separate DAMM v2 event/account parser is implemented and validated.

The token detail endpoint only accepts mints found in the certified Devnet directory. Mint, pool and transaction links carry the Devnet cluster parameter. Supply and price-derived market-cap estimates are denominated in SOL; they are test-network telemetry, not a USD valuation or a Mainnet asset value.

## Mainnet launch and wallet-buy release gate

This work does not enable Mainnet trading. The Mainnet release remains pinned to Mainnet and the existing DBC/DAMM swap, fee-claim and migration gates remain disabled.

The next independent workstream is:
1. Prove Helius cursor-paginated discovery finds newly created creator-owned Mainnet PoolConfigs and pools without truncation or cross-network contamination.
2. Implement quote-first DBC buys/sells for active curves and a separate DAMM v2 path after graduation.
3. Verify token metadata and pool discoverability using an actual newly launched Mainnet coin.
4. Test Phantom, Solflare and other supported wallet signing flows on real devices, including rejection, timeout and uncertain-submission handling.
5. Enable each transaction capability only after route, simulation, wallet approval, confirmation, and post-transaction account read-back checks pass.

A token being visible in Phantom or an explorer is not proof that a swap route is available. Do not tell users that every wallet can buy every token until those wallet and route tests are completed.
