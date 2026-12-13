# Current web application controls

This file describes the browser app on main. It does not authorize unattended execution or override provider/program rules.

## Manual Jupiter swap

| Control | Current behavior |
|---|---|
| Amount entry | User-editable SOL/token amount; no WELP per-buy upper ceiling is applied by the manual swap field. |
| Raw amount | Parsed into exact integer base units. Values must be positive and fit Solana's unsigned 64-bit instruction amount. |
| SOL balance | A buy quote is refused when the current wallet balance cannot cover the requested SOL plus the 0.003 SOL fee reserve. |
| Route | A fresh Jupiter order is required; route liquidity/provider restrictions still apply. |
| Token screening | Webacy must return a positive allow result. Unknown or blocked status fails closed. |
| Quote age | A stale quote is discarded before wallet signing. |
| Wallet | The connected wallet must still match the order taker and support the transaction version returned by Jupiter. |
| Slippage | The current dashboard requests 50 bps; the server execution policy validates against its configured maximum (default 50 bps). |
| Price impact | The dashboard blocks a quote above 2.5% price impact. |
| Referral fee | The server-owned Jupiter referral destination/rate must be configured and the returned fee must match. If not, order creation fails closed. |

**No WELP per-buy cap does not mean unlimited execution.** Wallet balance, transaction amount representation, quote liquidity, token screening, provider behavior, price impact, slippage, network fees and user approval are still mandatory.

## Market and signal surface

- `welp-market-quality-v2` returns a weighted market-quality score from 0 to 100; eligibility requires at least 80 and no hard blockers.
- `Watch` means the score is below 80 without a hard blocker. `Blocked` means one or more hard risk rules failed.
- Missing trade-count data contributes no positive buy-pressure points; missing inputs remain visible as warnings and cannot be represented as observed values.
- Scores are deterministic heuristics over provider data, not probabilities of profit or return forecasts.
- Missing or failed provider data must be rendered as unavailable, not invented.

## Launch Studio

- Main currently verifies a configured Meteora DBC PoolConfig and reads matching pool state from Solana RPC.
- Main does not currently submit Meteora create, buy, sell, fee-claim or migration transactions.
- The PumpPortal/Pump.fun route is separate and retains its own provider-specific initial-buy validation. It is not the manual Jupiter swap field and is not a Meteora DBC launch.

## Vault and protocol fees

- Anchor vault/treasury programs are source code and tests, not a verified production custody deployment.
- The 0.50% WELP protocol fee and 60/40 epoch design are not live treasury revenue.
- A Jupiter referral fee is a distinct third-party integration and must not be described as WELP's on-chain treasury fee.
