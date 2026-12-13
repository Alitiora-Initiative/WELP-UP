# Current web application controls

This document describes the browser app as it is implemented today. It is not an authorization for unattended trading.

## Market analysis

- The web scanner evaluates a curated set of trending Solana pools with available chart history and liquidity.
- Current analysis is deterministic and rule-based. It scores candidates; it does not use an autonomous AI model to submit orders.
- A signal is eligible only for scores from 80 through 98 inclusive. A score does not measure the probability of profit.
- Data providers, price marks, charts, quotes, token names, and liquidity figures can be incomplete, delayed, manipulated, or unavailable.

## Manual swaps

| Control | Current behaviour |
| --- | --- |
| Buy amount | User-entered SOL amount; no WELP per-buy minimum or maximum |
| Raw amount encoding | Positive unsigned 64-bit base-unit amount required by Solana token instructions |
| Wallet funds | Buy amount plus a 0.003 SOL fee reserve must fit the connected wallet balance |
| Quote / token safety | Webacy must clear the token and the configured Jupiter fee route must be available |
| Maximum quoted buy price impact | 2.5% |
| Maximum quote slippage | 0.50% under the current execution policy |
| Quote freshness window | 45 seconds |
| Entry signal score | 80–98 inclusive |

The custom amount field has no WELP-defined SOL ceiling or arbitrary minimum. A quote is still constrained by the connected wallet's available funds, the network fee reserve, Solana's u64 amount representation, the provider's available route/liquidity, current quote validity, price impact, slippage policy, and token-security checks. The user reviews the quote and signs every transaction in the connected wallet. The app does not take custody of keys or make unattended purchases.

A successful quote is not a guarantee that a transaction will execute at that price. Network fees, priority fees, price movement, route liquidity and token behaviour can change before confirmation.

## Wallet and user history

- The web interface signs only through the wallet session on the website. Quotes and swaps stay locked until that session is active.
- Profile transaction history reads signatures for the connected public address from Solana RPC, in selectable pages of 10, 25, 50, or 100.
- Portfolio snapshots and displayed strategy events are stored locally in the current browser, keyed by public wallet address. They are not synchronized and are not a complete ledger.
- Public wallet addresses and on-chain transactions are visible on Solana.

## Planned vault requirements

These controls are user-approved design goals only. The vault is not implemented or available:

- The user chooses and explicitly confirms the SOL allocation.
- The vault is isolated and funded by the user through the website wallet session.
- The user may set a strategy allocation/spending budget that limits what an executor may use. This is not a platform-imposed deposit or withdrawal ceiling.
- Any per-position risk limit must be clearly disclosed and enforced on-chain. It does not create a platform maximum deposit or withdrawal.
- The user can stop or revoke the agent's authority and withdraw available vault assets to their wallet at any time.
- AI market analysis, entry selection, trade execution, position monitoring, and take-profit/exit logic operate only under those enforced limits.
- The deployed program and executor receive independent security review, published addresses and audit details, explicit user consent, and tested revocation/withdrawal paths before real funds are enabled.

An interface setting by itself is not a secure on-chain limit. A withdrawal may require closing an open token position or withdrawing that token as-is; network congestion and liquidity can affect conversion and timing. Withdrawals remain limited by the user's actual available assets, open positions, transaction validity, rent requirements, and network/liquidity conditions. These are operational constraints, not a hidden numeric ceiling.

## Separate legacy runner

The Python CLI under `welp/` is a separate scanner path, not the browser swap panel. The following defaults are for that legacy CLI only and are not applied to browser wallet swaps:

| Legacy runner setting | Default |
| --- | ---: |
| Buy input default | 0.001 SOL |
| Minimum buy | 0.001 SOL |
| Maximum buy | 0.02 SOL |
| Minimum estimated wallet equity to quote | $0.50 |
| SOL fee reserve check | 0.003 SOL |

The CLI's `WELP_MAX_TRADE_SOL` setting affects only this separate runner; it does not cap browser wallet swaps. The CLI does not sign swaps. Live swaps run only after a wallet connects on the website.
