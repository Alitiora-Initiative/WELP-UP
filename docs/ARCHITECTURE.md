# WELP UP system architecture

**Updated:** 13 December 2026.

## Current system

- **Frontend:** Next.js, React and TypeScript. Responsive browser application.
- **Wallet:** Solana Kit/Wallet Standard. The connected wallet remains the owner of signing decisions.
- **Market data:** Jupiter Tokens API v2 plus configured providers and public Solana RPC reads.
- **Scoring:** versioned `welp-market-quality-v2` weighted 0–100 heuristic with an 80-point eligibility floor; Watch and hard Blocked outcomes are counted separately. Missing trade counts add no positive score. Scores are not probabilities or promises.
- **Swap:** server-validated Jupiter Swap API v2 order; explicit browser wallet signature; Solana confirmation and finality reconciliation.
- **AI:** bounded, one-request, read-only market commentary.
- **Launch Studio:** main verifies a Meteora DBC partner PoolConfig and discovers real pools. PumpPortal/Pump.fun is a separate legacy route.
- **Programs:** Anchor vault/treasury source remains unreleased and must not be treated as deployed custody or fee settlement.

## Manual swap path

The browser converts the entered amount to an exact raw-unit integer. Positive amounts must fit u64. For SOL buys, the connected wallet's observed balance must cover the amount plus a 0.003 SOL reserve. The server checks the token with Webacy and requires the configured Jupiter referral account/rate before requesting an order. The dashboard validates quote age, wallet match, 50-bps slippage and 2.5% maximum price impact before asking the wallet to sign.

No WELP per-buy upper cap is imposed on this manual form. Wallet funds, protocol data types, provider route/liquidity, screening and quote rules are still enforced.

## Trust boundaries

- No private keys or seed phrases are accepted by server routes.
- Provider credentials remain server-side.
- Provider response data and metadata are untrusted input.
- Unknown/failed risk results fail closed for transaction preparation.
- AI cannot call transaction tools or modify scoring outcomes.
- A prepared order is not a signed transaction; a submitted transaction is not finalized until chain state supports it.

## Launch paths

Production Meteora DBC integration is currently read-only. No DBC create, first-buy, swap, claim or migration transaction is enabled on main. PumpPortal is a separate legacy public Pump.fun provider route and must never be labelled as Meteora.
