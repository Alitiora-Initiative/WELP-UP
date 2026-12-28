# WELP UP Launchpad UX System

## Product promise

WELP UP is a non-custodial Solana launchpad built on Meteora Dynamic Bonding Curve (DBC). It helps users discover verified WELP pools, inspect on-chain state, launch creator-owned tokens through wallet-approved transactions, trade eligible non-graduated DBC pools, and review the fee and liquidity boundaries that apply after launch.

The interface must distinguish live on-chain state, read-only market context, transaction preparation, wallet approval, confirmed receipts and gated features. A configured protocol destination or displayed status is not proof that a Mainnet migration, liquidity position or lock exists.

## Information architecture

1. **Discover — `/`:** live WELP DBC pools grouped by new, graduating and graduated state.
2. **Explore — `/coins`:** search, filter, compare and sort verified WELP launches. Saved mints and price alerts are optional browser-local conveniences.
3. **Inspect — `/token/[mint]`:** verified pool and mint state, reserves, curve progress, parsed swaps, holders, authorities, fee telemetry and separately labelled external market context.
4. **Launch — `/launch`:** prepare token identity and public IPFS metadata, choose Blitz or Titan, create or reuse the creator-owned PoolConfig, review a live cost quote, simulate and request wallet approval for the atomic DBC pool-plus-positive-first-buy transaction.
5. **Trade — `/trade`:** quote-first Mainnet DBC buys and sells for verified, non-graduated WELP pools only. Graduated DAMM v2 pools must not use the DBC swap path.
6. **Track — `/rewards` and `/portfolio`:** creator/partner fee telemetry and eligible wallet holdings. Original creators can claim their own DBC trading fees on verified, non-migrated pools. The configured WELP partner wallet can claim partner DBC trading fees on verified, non-migrated pools and WELP pool-creation allocations across verified pools; all claims require the matching wallet and explicit approval.
7. **Understand — `/system-status`, `/safety`, `/docs`, `/whitepaper`, `/devnet-evidence`:** live release scope, non-custodial boundaries, technical documentation, protocol disclosures and archived Devnet-only evidence.

## Creator launch flow

- Token identity fields and the selected image are prepared for public IPFS metadata. Pinning metadata alone does not create a token or pool.
- The creator prepares or reuses a matching creator-owned immutable PoolConfig, then prepares a DBC pool creation bundled atomically with a positive first buy.
- The app must show a fresh transaction-cost quote, simulation results and required funding before opening the wallet.
- The wallet must explicitly approve the transaction. WELP never receives a seed phrase/private key, never signs for the user and must not persist temporary mint keypairs, transaction drafts or expired quotes in browser storage.
- After submission, the app confirms the transaction and reads back the mint and pool state. A receipt for one wallet/device path is not proof of universal wallet compatibility.
- Creator drafts are stored locally under the connected public wallet address and active Solana cluster. The UI restores only the current wallet's draft; a wallet change hides the previous form until the new wallet's draft is loaded. Drafts do not sync across devices and are not encrypted or uploaded to a WELP account service.
- Browser-local creator drafts may restore user-entered fields and already-pinned public metadata only. The live quote, creator config quote and atomic pool transaction must always be rebuilt; expired quotes, prepared transactions and mint keypairs are never restored.

## WELP trading terminal

- The asset list comes from `/api/pools`, not arbitrary mint search, external trending lists, sponsored listings or user-submitted addresses.
- Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools. The trade desk obtains a fresh venue quote, validates minimum output and costs, simulates the exact transaction, then requests explicit wallet approval and verifies the confirmed result.
- The UI must disable execution when the pool is unverified or graduated, the quote is stale or missing, simulation fails, wallet signing is unsupported, the required accounts are invalid, or another release guard applies. The disabled state must explain the reason in plain language.
- Never label an estimate as a quote unless it comes from the selected venue with freshness, slippage, fees and minimum-output fields.
- A missing configuration, empty directory or missing route must remain an explicit empty/unavailable state; never insert test coins or synthetic prices.
- Each token detail page and portfolio holding may link into `/trade?mint=<mint>`. The selected mint must still be found in the server-fed verified WELP list before the order card is populated.
- Migrated DAMM v2 pools must not reuse the DBC swap action. WELP-managed DAMM v2 migration submission and integrated position-fee claims remain gated until separately implemented and verified. Do not promise automatic migration based on keeper thresholds that have not been verified for WELP's custom profiles.

## Fees, claims and migration disclosures

- Creator and partner fee telemetry must be labelled as accrued on-chain amounts, not guaranteed withdrawable balances.
- Original-creator DBC fee claims are enabled only for the original creator of an eligible verified, non-migrated WELP pool.
- Partner DBC trading-fee and pool-creation-fee claims are enabled across verified pools for the configured WELP partner wallet; partner trading claims stop after DBC graduation.
- DBC PoolConfig destination and 50% partner / 50% creator permanent-lock allocation are configuration settings. They do not prove a migrated DAMM v2 position NFT, escrow state or permanent lock.
- Meteora's published standard WSOL keeper threshold does not establish automatic migration for WELP's custom Blitz/Titan thresholds. State unverified keeper eligibility clearly.
- Devnet migration receipts are Devnet-only and must never be presented as Mainnet position evidence.

## External market context

- Token Details may display read-only Jupiter Price API v3, DEX Screener and GeckoTerminal information after the mint and WELP pool are verified.
- Jupiter is a last-qualifying-trade reference, not an executable quote. DEX Screener may show a separate highest-liquidity pair. GeckoTerminal pool details and candles belong to a separate external pool.
- External prices, volume, liquidity and candles must never overwrite on-chain DBC reserves, curve price or trade history. Label each provider, pool identity and freshness separately.
- Stryke is not queried or integrated in this release. Do not present it as an active provider.

## Visual system

- Use dark charcoal/near-black surfaces and WELP warm orange for primary brand accents, navigation hover/active text, page headings and informational actions.
- Preserve semantic state colors: green for positive/success/confirmed receipts and buy direction; red for errors and sell direction; amber for warnings, risk notices and uncertain states. Do not recolor every status to brand orange.
- Use consistent page gutters, vertical spacing, heading scales, card radii and control heights. Keep long-form Documentation narrower than transactional workspaces for readability.
- Keep body copy high-contrast and readable; labels must not be reduced to decorative microtext.
- Use monospaced presentation for addresses, signatures and raw protocol values.
- Desktop card grids should reduce for tablet and become single-column on narrow mobile screens. Prevent horizontal overflow at 320px and keep touch targets usable.
- Show visible keyboard focus, semantic headings, accessible names and associated form labels.
- Every public route must define a page-specific title, accurate description and canonical URL.
- Respect `prefers-reduced-motion` and `prefers-reduced-transparency`.
- Use the shared 980px breakpoint for the sidebar's off-canvas drawer and its interaction logic. A closed mobile drawer must be inert and hidden from assistive technology; an open drawer traps keyboard focus, locks background scrolling, closes with Escape and restores focus to its menu button.
- Sidebar hover feedback remains text-only; keep the logo and navigation icon visually steady.

## Interaction and data rules

- One primary task per page. Do not duplicate the same navigation in the sidebar and header.
- Do not show disabled Buy/Sell/Claim controls that look actionable without explaining the exact restriction. Keep enabled controls disabled while loading or while their quote/eligibility checks are incomplete.
- Show the source and freshness of dynamic data. Keep loading, empty, stale, partial and unavailable states distinct.
- Do not show mock tokens, synthetic trades, synthetic candles, fake fees or fabricated portfolio values.
- Copy-address controls must expose the exact mint/pool address and report copy failure accessibly.
- External explorer links must use the current active cluster.
- Public market data is informational only and never authorizes a trade.
- Browser storage may hold user conveniences such as saved coins, price alerts and creator form drafts. Never persist private keys, seed phrases, temporary mint keypairs, prepared transactions or expired quotes.
