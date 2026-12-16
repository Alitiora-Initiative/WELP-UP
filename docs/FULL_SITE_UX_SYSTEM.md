# WELP UP Launchpad UX System

## Product promise

WELP UP lets a user discover Meteora DBC pools, inspect real on-chain state and prepare public creator metadata. The interface must never imply that a read-only status is an enabled transaction.

## Information architecture

1. **Discover:** homepage shows configured DBC pool groups and live data.
2. **Explore:** `/coins` offers search, filters and sorting for discovered pools.
3. **Inspect:** `/token/[mint]` shows reserves, price, migration state, parsed swaps, holders, authorities and fee telemetry.
4. **Prepare:** `/launch` collects a token identity and publishes image/metadata to IPFS. It does not mint or create a pool.
5. **Track:** `/rewards` shows DBC fee telemetry and `/portfolio` shows wallet-owned DBC holdings.
6. **Understand:** `/system-status`, `/safety`, `/docs` and `/whitepaper` explain service status, boundaries and protocol behavior.

## WELP trading terminal

- `/trade` is a market and order workspace for WELP-created, on-chain-verified launches only.
- The asset list comes from `/api/pools`, not arbitrary mint search, external trending lists, sponsored listings or user-submitted addresses.
- The page separates active DBC curve pools from migrated DAMM v2 pools and shows the venue as a sourced state.
- The Buy/Sell direction selector may be previewed while Mainnet trading is blocked, but the submission button must be visibly disabled and explain why.
- Never show an estimated output as a quote unless it comes from the venue SDK/API with freshness, slippage, fees and minimum-output fields.
- A missing configuration, empty directory or missing route must remain an explicit empty state; never insert test coins or synthetic prices.
- Each token detail page and portfolio holding may link into `/trade?mint=<mint>`. The selected mint must still be found in the server-fed WELP list before the order card is populated.
- Migrated DAMM v2 pools must not reuse the DBC swap action. Use a separately certified venue path.

## Visual system

- Dark charcoal/near-black surfaces with the established lime accent.
- High-contrast readable body copy; labels must not be reduced to decorative microtext.
- Consistent action heights, input sizes and spacing.
- Monospaced presentation for addresses, signatures and raw values.
- Desktop card grids, tablet reductions and mobile single-column layouts.
- Visible keyboard focus, semantic headings and accessible names.
- Respect `prefers-reduced-motion`.

## Interaction rules

- One primary task per page. Do not duplicate the same navigation in the sidebar and header.
- Do not show disabled Buy/Sell/Claim forms that look actionable. Explain the read-only boundary in plain language.
- Show the source and freshness of dynamic data.
- Keep loading, empty, stale and unavailable states distinct.
- Do not show mock tokens, synthetic trades, synthetic candles, fake fees or fabricated portfolio value.
- Copy-address controls must expose the exact mint/pool address.
- External explorer links must use the current active cluster.
