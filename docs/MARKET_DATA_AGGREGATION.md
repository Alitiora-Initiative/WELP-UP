# WELP UP market-data aggregation

## Scope

WELP keeps Solana RPC as the authority for a verified WELP launch: mint, DBC pool, creator, reserves, curve progress, migration status, authority state and parsed WELP pool swaps. External aggregators are supplementary market context. Their prices, liquidity, volume and candles must never overwrite the on-chain DBC fields or be presented as WELP-specific reserves.

The Mainnet token market endpoint is:

- \`GET /api/market/{mint}\`
- It first calls the same verified WELP pool-detail route used by the token page. An arbitrary mint is not sufficient to query the public market adapters through this route.
- It returns provider-specific state, source, timestamp and methodology. An unavailable or filtered source stays unavailable; the application does not synthesize prices or candles.

## Providers

| Provider | Endpoint | Purpose | Rules |
|---|---|---|---|
| Jupiter Price API v3 | \`GET https://api.jup.ag/price/v3?ids={mint}\` | USD reference price and Solana block ID | Last qualifying trade reference, not an executable quote or oracle. Missing tokens remain unavailable. Optional \`JUPITER_API_KEY\` is server-side only. |
| DEX Screener | \`GET https://api.dexscreener.com/token-pairs/v1/solana/{mint}\` | Best-liquidity discovered pair, USD price, liquidity, volume, 24h change and trades | Highest-liquidity pair with the WELP mint as base token is displayed. That pair may be outside the WELP DBC pool. |
| GeckoTerminal | \`GET /api/v2/networks/solana/tokens/{mint}/pools\` and pool OHLCV | External pool identity, reserve, volume and 1-minute OHLCV | The chart is explicitly labelled with the external pool. Public API is beta, cached and rate-limited; WELP caches provider reads for 90 seconds and does not scrape HTML. |
| Stryke | \`https://api.stryke.gg/api/v2\` | Optional future market-intelligence and OHLCV provider | Not queried in this release. Its exact Solana OHLCV route and response contract must be validated, and \`STRYKE_API_KEY\` must be configured server-side before integration. |

## Freshness and failure handling

- Market reads are server-side only; provider credentials are never sent to the browser.
- Provider requests have timeouts and framework cache windows. The endpoint does not loop or poll providers rapidly.
- Jupiter returns a Solana block reference; the UI identifies it as a last-trade reference, not a trade quote. For execution price, the app must request a fresh transaction quote from the selected swap venue.
- GeckoTerminal public API documentation describes a roughly one-minute cache and approximately 10 requests per minute. The app requests 1-minute OHLCV with a 90-second cache and displays missing data honestly.
- DEX Screener's token-pairs endpoint is used instead of scraping its website.
- If one provider fails, other provider cards remain visible. No external source is silently substituted for another.
- The existing WELP on-chain chart remains separate and is still derived from parsed DBC pool-vault deltas. External candles are not relabelled as WELP DBC trades.

## Trading boundaries

This endpoint is read-only. It does not produce a transaction, alter a quote, sign a wallet request, submit a swap, migrate a pool or claim fees. Jupiter Price API is not Jupiter Swap API. Any Jupiter/DAMM swap integration needs its own quote-first, wallet-signature, exact transaction review, confirmation and post-trade read-back release gates.
