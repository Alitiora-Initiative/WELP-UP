# WELP UP — launchpad UX and visual system

**Updated:** 13 December 2026  
**Scope:** the active Next.js Meteora DBC launchpad, creator metadata studio, token telemetry, accrued-fee dashboard, wallet portfolio, status, documentation and legal pages.

This is an interface specification, not a claim that every protocol capability is active. Every page must reveal its actual data source and release boundary.

## Product direction

WELP UP is a non-custodial Solana meme-token launchpad and trading terminal built around Meteora Dynamic Bonding Curve discovery and DAMM v2 graduation telemetry. Its interface should communicate real chain state, transparent economics, wallet ownership and clear transaction availability.

## Visual system

- Near-black and charcoal surfaces, green/lime primary actions, high-contrast text and quiet borders.
- Tabular figures and monospaced addresses, signatures, timestamps and token quantities.
- Clear display headings; labels and helper text remain legible on mobile.
- Responsive card layouts: desktop columns, tablet reductions, mobile stacked forms and columns.
- Semantic headings, labelled fields, keyboard operation, visible focus and reduced-motion support.

## Design principles

1. **Data before decoration.** Prices, balances, fees, reserves and timestamps come from identified sources.
2. **No synthetic financial content.** Do not fabricate tokens, prices, volume, trades, candles, balances, P&L, fee accrual or liquidity.
3. **Unknown is not passed.** Missing RPC fields, authorities, metadata and lock state remain unknown or unavailable.
4. **State the source.** Pool data comes from Helius RPC, token display metadata from Helius DAS, SOL/USD reference from public DEX Screener WSOL pairs, and creator metadata from Pinata/IPFS.
5. **Separate status from execution.** Reading a PoolState, pinning metadata or preparing a quote is not a signed or confirmed Solana transaction.
6. **Explicit signing.** A future transaction UI must show the exact instructions, payer, amount, fee, slippage, min output and simulation result before wallet approval.
7. **No false lock guarantees.** DBC migration state alone does not prove DAMM v2 LP locking.
8. **Accessible empty states.** Loading, unavailable, stale and no-activity states must be visually and semantically distinct.

## Active route map

| Route | Purpose | Release boundary |
|---|---|---|
| `/` | DBC launchpad discovery: new, graduating and migrated pools | Only verified pools from configured PoolConfig; no sample assets. |
| `/launch` | Creator identity and IPFS metadata preparation | Does not mint a token or create a pool. |
| `/token/[mint]` | Token war room with actual parsed swap history, candles, holders, authorities and fees | DBC/DAMM trading signing remains disabled; LP lock unverified. |
| `/rewards` | Creator, partner and protocol fee telemetry | Fee claims disabled. |
| `/portfolio` | Connected wallet SOL and configured WELP DBC holdings | Quick-sell disabled. |
| `/system-status` | Helius, Pinata, PoolConfig and price-source status | Shows missing configuration and disabled transactions. |
| `/docs`, `/whitepaper` | Product architecture and protocol disclosures | Must match source and release gates. |
| `/safety`, `/terms`, `/privacy` | Safety and legal information | Does not replace independent legal review. |
| `/launch-studio` | Compatibility redirect to `/launch` | No legacy PumpPortal launch flow. |

## Shared page anatomy

1. Breadcrumb, page title and concise purpose.
2. Source/status label beside live data.
3. Primary action or explicit disabled reason.
4. Metrics only when supported by chain or named provider data.
5. Main task surface: cards, form, chart, fee ledger or token account table.
6. Provenance, limitations and contextual warnings.
7. Stable loading, empty, stale and error states.

## Discovery terminal

- Uses only `/api/pools`; do not depend on generic market-board data for launchpad card identity.
- Shows Helius DAS name/symbol/image only for the mint address belonging to the decoded DBC pool.
- Search covers token mint, symbol, creator and pool account.
- “King of the Hill” means the most advanced active curve with an observed swap. It is not a price or return prediction.
- New-creation anti-sniper data comes from the configured on-chain fee schedule and current Solana slot. Slot count is authoritative; seconds are approximate.
- Graduated pools display migration state only. “100% LP locked” remains hidden until DAMM v2 position/escrow proof exists.

## Creator studio

- Logo accepts PNG, JPG, WEBP or GIF up to 5 MB.
- Metadata fields are validated before Pinata upload.
- Image uploads use a short-lived size/MIME-restricted signed URL and go directly from browser to Pinata; the server pins only the metadata JSON.
- Pool creation, mint signing and atomic first-buy are visibly disabled until their transaction release gates pass.

## Token war room

- Price chart and tape use parsed transaction history with actual base/quote vault token-balance deltas.
- Zero valid swaps show “Awaiting First Trade”, never mock candles.
- Mint/freeze authority state must distinguish revoked, active and unknown.
- Largest token accounts are not represented as unique owners if owner resolution is unavailable.
- Accrued quote fee fields are not represented as claimed or withdrawable balances.
- Buy/sell forms explain that transaction building is disabled.

## Rewards and portfolio

- Fee totals are decoded from the live PoolState fields. A truncated discovery list must disclose partial aggregate totals.
- A creator or partner claim is not advertised as available until a valid claim transaction is simulated and confirmed.
- Portfolio holdings are wallet-owned SPL and Token-2022 accounts matched to discovered DBC mints.
- Migrated-token USD values remain unavailable until a DAMM v2 price source is implemented and verified.
- Quick-sell is disabled.

## Release contract

Pool creation, atomic first-buy, DBC swaps, creator/partner claims and DAMM v2 migration submission remain disabled until:
- the pinned Meteora SDK dependency graph passes production security audit;
- the Solana Kit Wallet Standard signing bridge is verified;
- exact transactions are simulated on the intended cluster;
- Devnet create, buy, sell, claims and migration lifecycle tests pass; and
- resulting DAMM v2 position/escrow allocations and lock conditions are decoded.

The connected wallet remains the only future user-signing authority. The server must not receive a wallet or partner private key.
