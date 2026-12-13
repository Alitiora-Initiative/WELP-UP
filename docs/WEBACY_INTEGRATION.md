# Webacy security controls in WELP UP

**Updated:** 13 December 2026. Webacy is a server-side risk dependency in the live manual swap and legacy creator-link flows. It is not an independent audit or a guarantee that an asset or URL is safe.

## Solana pre-swap screening

Before the server requests a Jupiter order, `POST /api/order` identifies the non-SOL mint and calls:

`GET https://api.webacy.com/trading-lite/{mint}`

The API key is read only from `WEBACY_API_KEY` on the server and sent in the `x-api-key` header.

The current policy in `lib/server/webacy-policy.ts` is:

- **Allow:** `isHoneypot === false` and numeric `riskScore < 50`.
- **Block:** `isHoneypot === true` or `riskScore >= 50`.
- **Unknown/fail closed:** missing key, timeout/provider error, unreadable response, absent/non-boolean honeypot field or invalid/missing score. No signable Jupiter order is returned.

Only after Webacy clears the token does the order route check server-owned Jupiter referral fee configuration and request an order. This is token screening, not simulation of the serialized Solana transaction. Webacy's EVM transaction simulation examples do not prove a Solana Jupiter transaction is safe.

## Legacy PumpPortal creator-link screening

Before a separate PumpPortal/Pump.fun launch transaction is prepared, creator website, X and Telegram links can be checked through:

`POST https://api.webacy.com/url/check`

Current URL policy in `lib/server/webacy-policy.ts`:

- Block if `isPhishing === true` or `isMalware === true`.
- Treat missing/invalid indicators as unknown and fail closed.
- Block a URL risk score above 40.
- A user may omit optional links instead of publishing unverified links.

This is the legacy Pump.fun integration. It is not the Meteora DBC transaction path.

## Boundaries

- Keep `WEBACY_API_KEY` server-side; never use a `NEXT_PUBLIC_*` variable.
- Provider failures/unknown fields must never be converted to allow.
- Webacy indicators are not proof of safety, liquidity, token legitimacy or audit status.
- Token screening is not wallet authorization, transaction decoding, slippage control or trade simulation.
- The swap route still requires wallet, amount, referral, quote and execution-policy checks.
- The optional Webacy console is supplemental; its display is not the authoritative transaction gate.

## References

- https://docs.webacy.com/guides/dex-token-screening
- https://docs.webacy.com/guides/dapp-browser-security
- https://docs.webacy.com/guides/wallet-security
- https://docs.webacy.com/guides/transaction-simulation
