# WELP UP — full-site UX and visual system

**Updated:** 13 December 2026  
**Scope:** the current Next.js Solana market console, wallet-signed swap desk, staged Meteora Launch Studio, account/status pages and legal/documentation surfaces.

This is an experience specification, not a claim that every route or protocol capability is active. Each page must make its real provider state and release boundary clear.

## Product design direction

WELP UP is a Solana market research and wallet-signed trading console, not a generic token launch site or an autonomous trading service. The interface should feel like a precise market workspace: clear data provenance, readable numbers, obvious wallet state and explicit transaction boundaries.

### Visual system

- **Application shell:** near-black/charcoal surfaces, green/lime primary actions, high-contrast text and quiet borders.
- **Numerical data:** tabular figures and monospaced addresses, signatures, timestamps and token quantities.
- **Launch Studio:** a distinct warm beige workspace with orange actions and gold accents. Its visual language should not be mistaken for a separate production protocol.
- **Typography:** clear display headings and restrained UI text; labels and helper text remain legible at phone widths.
- **Controls:** primary actions are visually obvious; dangerous/unavailable actions use explicit blocked states and a reason.
- **Responsive:** desktop uses the wider workspace; tablet reduces columns; small screens stack cards/forms and never force page-wide horizontal overflow.

## Design principles

1. **Data before decoration.** Prices, balances, fees, reserves and timestamps must come from identified sources and carry loading/stale/unavailable/error states.
2. **No synthetic financial content.** Never present fabricated prices, volume, market cap, holdings, P&L, fills, TVL, user counts, agent activity or token launches as live.
3. **Separate concepts.** A market signal is not a trade recommendation; a wallet balance is not a vault balance; a provider quote is not a fill; source code is not a deployed program.
4. **One clear action.** Each task surface has one primary action or an explicit disabled reason.
5. **Explicit signing.** A supported swap shows the exact asset, amount, route, slippage, impact, fee and minimum output before the wallet prompt.
6. **Useful empty states.** Explain missing data/dependencies and the safe next step. Unknown is not zero and must not become allow.
7. **Responsive by default.** Cards wrap, grids collapse, forms stack, and tables use bounded local horizontal scrolling only where necessary.
8. **Accessible by default.** Semantic headings, labelled fields, keyboard navigation, visible focus, reduced motion and readable contrast.
9. **Honest feature labels.** Production Meteora is read-only; PumpPortal is a separate legacy route; vault/agent/strategy/governance surfaces must show their actual status.

## Current route map

| Route | Current page purpose | Release boundary |
|---|---|---|
| `/` | Overview and market pulse | Provider-sourced information only. |
| `/markets` | Live Solana market board | Missing/stale values remain explicit. |
| `/signals` | Deterministic rule outcomes | 80–98 score is a filter, not profit probability. |
| `/swap` | Jupiter order review and wallet handoff | User signs; screening/fee/quote/risk checks apply. |
| `/launch-studio` | Meteora DBC config/pool discovery and staged creator workspace | DBC transactions are not enabled on production main. |
| `/token-explorer` | Token/mint information | Public/provider data; not a safety guarantee. |
| `/risk-dashboard` | Risk and provider status | Risk indicators are not audits. |
| `/portfolio` | Connected wallet holdings snapshot | Wallet assets only; not a verified P&L ledger. |
| `/history` | Public on-chain transaction history | Does not represent a complete internal ledger. |
| `/activity`, `/activity-logs` | Activity feed and browser-local activity | Clearly label local-only records. |
| `/automation` | Browser-local market watch policies | No persistent unattended trading service. |
| `/agent` | AI market analyst | One-request read-only commentary; no wallet/tools. |
| `/autonomous` | Agent/runtime permission status | No autonomous swap execution enabled. |
| `/leaderboard` | Tracked market/activity view | No fabricated ROI, P&L or copier statistics. |
| `/strategy-marketplace` | Strategy listing/status surface | No verified performance or settlement implied. |
| `/vault` | Vault source/readiness status | Funding and automated execution remain disabled. |
| `/governance`, `/referral` | Governance/referral information | No live voting or reward settlement claimed. |
| `/api-keys` | API access/status information | No insecure client-side secret storage. |
| `/profile`, `/settings` | Wallet profile and local preferences | Public wallet identity and supported local preferences. |
| `/dashboard` | Compatibility route to markets | Keep redirect behavior clear. |
| `/agent-monitor` | Agent/status information | Status only, not proof of a running execution process. |
| `/system-status`, `/support` | Dependency status and assistance | Show explicit provider errors. |
| `/docs`, `/whitepaper` | Product and protocol documentation | Implemented vs planned must be separate. |
| `/safety` | Current controls and risk disclosures | Must match current code and `LIMITS.md`. |
| `/terms`, `/privacy` | User-facing legal documents | Preserve legal content; obtain legal review independently. |

## Shared page anatomy

1. Breadcrumb, page title and concise purpose.
2. A source/status label beside live data.
3. Primary action or explicit disabled reason.
4. Metrics only when supported by actual data.
5. Main task surface: table, form, chart, policy list or transaction list.
6. Provenance, limitations and contextual warnings.
7. Stable loading, empty, stale and error states.

## Interaction contracts

### Markets and signals
- Show provider/source and last update time.
- Preserve stale data only with a visible stale label.
- Distinguish zero from unknown/unavailable.
- Filters and sorting must be keyboard-accessible and composable.
- Deterministic scores display their blockers/warnings; no score guarantees a successful trade.

### Manual Jupiter swap
- A quote is not a transaction or fill.
- Wallet/network changes invalidate a prepared quote.
- Review shows pay/receive, minimum received, fee, route, slippage, price impact and quote age.
- Manual SOL amount has no WELP per-buy maximum. Wallet balance, 0.003 SOL fee reserve, u64 representation, Webacy, route liquidity and current impact/slippage checks remain.
- The connected wallet signs; no automatic retry after uncertain submission.

### Launch Studio
- Production Meteora DBC status is read-only discovery.
- Do not enable create, first-buy, swap, fee claim or migration buttons without their own release evidence.
- PumpPortal/Pump.fun is a separate legacy provider route, not a Meteora pool.
- The beige/orange/gold design indicates the creator workspace; it does not indicate that signing is enabled.

### Vault and agent
- Missing program IDs, unverified authority or incomplete provider configuration must fail closed.
- The AI analyst has no wallet, signer, transaction or agent-execution tools.
- Vault funding, withdrawal, delegation and automated execution remain disabled until separately deployed and audited.

### Navigation
- Keep current workspace grouping and direct routes clear.
- Desktop menus are pointer/keyboard operable and Escape dismisses overlays.
- Mobile navigation has explicit expanded state and sufficiently large tap targets.

## Implementation note

This UX specification describes the intended/implemented presentation. It does not enable any protocol capability. Every route must show the actual state from its API and must never imply that a planned feature is live.
