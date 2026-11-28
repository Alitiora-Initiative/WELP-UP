# WELP UP

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e)](LICENSE) [![Solana: Staging + Mainnet reads](https://img.shields.io/badge/Solana-Staging%20%2B%20Mainnet%20Reads-111111)](https://welpup.fun)

WELP UP is a Solana market research and wallet-signed trading interface at [welpup.fun](https://welpup.fun). Fork the repo, open a pull request, and send updates. Reviewers merge changes that keep live data honest and wallet signing in the user's wallet. It provides live market reads, rule-based signals, wallet-derived portfolio data, market analysis and a token launch interface.

## Current feature boundaries

The public product defaults to Solana Mainnet for the legacy Pump.fun and Jupiter swap integrations. A separate non-production Devnet configuration is available for WELP program staging. Market data is still explicitly mainnet-derived in both environments. Meteora DBC and Raydium LaunchLab are shown as planned integrations and are not yet transaction-ready.

- **Markets and signals:** read live upstream Solana market data. Feed or RPC outages are reported as unavailable; the app does not fabricate prices, balances, listings or volume.
- **Trading:** Jupiter Swap API v2 orders are designed for user review and wallet signing; automated trading and custody are not enabled. WELP swap order and execute routes fail closed until a server-side Jupiter referral account and fee are configured. Each returned order must include the configured fee basis points. This referral route is separate from WELP's undeployed on-chain treasury program and does not implement the proposed 60/40 treasury settlement.
- **Pump launch:** the launch route prepares a PumpPortal `create` transaction targeting the Pump bonding-curve pool; the connected wallet must sign it, and the site submits the signed transaction to Solana. A successful transaction's mint is its Solana contract address (CA). This does not guarantee listing or indexing by third-party platforms.
- **Custom supply and decimals:** the WELP program is not executable on mainnet. Keep the rail disabled until the binary and program ID are verified, an independent security review is complete, and both `WELP_LAUNCHPAD_ENABLED` and `WELP_LAUNCHPAD_SECURITY_REVIEWED` are explicitly enabled.
- **Lean protocol roadmap:** the previous fundraiser is retired. WELP's future activation target is $100 ($80 programs/provider configurations, $10 planned WELPUP token launch, $10 Jupiter referral accounts/operations) for late November 2027. This is not funded and is not a guaranteed cost estimate; current SOL pricing, program byte sizes, rent and provider fees must pass read-only preflight before spending.
- **Graduation and DEX listing:** platform support, graduation, indexing and CoinGecko inclusion are controlled by third parties and are not promised by mint creation alone.

## Security and operations

WELP does not ask for seed phrases. Every supported asset transfer requires the user's wallet signature. Never place private keys in source, issues, chat, browser storage or deployment logs. A deployment key must be protected outside the application, funded only for a reviewed deployment, and used only after reproducible builds, tests, security review and verification of program ID, binary, upgrade authority, treasury and fee destinations.

The current Anchor source and sample program IDs are not evidence of a deployed or audited mainnet program. No user funds should be sent to a program/PDA until deployed code and permissions have been independently verified. A Jupiter referral fee applies only to orders requested through WELP's configured Jupiter route; it does not tax direct trades on Pump, Jupiter or other DEXs. The proposed 14-day 60/40 allocation is a policy design until implemented and verified on-chain.

### Release readiness and staging boundary (2026-11-29)

- The planned WELP launchpad registry and fee-splitter source projects and deployable artifacts are not present. The existing Anchor launchpad and vault crates must not be represented as those new programs.
- The custom-supply launch rail remains gated by an executable program on the selected cluster and explicit operator release flags. A checked-in program ID is not proof of a deployed production program.
- The Jupiter order path verifies the deterministic referral token account for the feeMint selected by Jupiter before returning a signable transaction. A missing or uninitialized account fails closed; this does not implement the future 60/40 settlement program.
- NEXT_PUBLIC_SOLANA_CLUSTER=devnet and SOLANA_CLUSTER=devnet select Devnet wallet/RPC behaviour for a non-production staging deployment. Jupiter Swap API v2 and PumpPortal are blocked in Devnet mode; no unsupported mainnet transaction is returned to a Devnet wallet.

## Local development

Requirements: Node.js, npm, Rust and Anchor. From the repository root:

```sh
npm ci
npm run lint
npm run typecheck
npm run build
```

For program work, run the pinned Cargo/Anchor build and program tests in the Linux filesystem under WSL. Report frontend compilation, Rust host tests, SBF builds, integration tests, security review and mainnet verification as separate evidence; one does not imply the others.

For non-production staging, set NEXT_PUBLIC_SOLANA_CLUSTER=devnet, NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com, SOLANA_CLUSTER=devnet and SOLANA_RPC_URL=https://api.devnet.solana.com in Vercel Preview or a local environment only. The manual npm run devnet:deploy command deploys the existing Anchor workspace programs only and requires local Devnet-only program keypairs matching declared public IDs. It does not deploy the planned registry/splitter or external provider configurations.

npm run mainnet:preflight is read-only. It fetches the live SOL/USD price and mainnet rent/balance data, then reports blockers. npm run mainnet:activate is a safety gate only and intentionally performs no transaction until the missing audited programs, SDK integrations and release evidence have been implemented.

## Third-party token compatibility

A Solana CA is a mint address. Wallets and platforms may recognize it, but market pages and trading routes depend on each platform's supported pools, liquidity, metadata, indexing delays and policies. Pump bonding-curve trading, Jupiter routing, DexScreener discovery, FOMO support and CoinGecko listing are separate capabilities. Verify each platform directly; do not claim universal compatibility.

## Launchpad requirements and actual support

- **Bonding curve:** the Pump launch route delegates creation to PumpPortal's public Pump pool. WELP does not operate its own curve or control Pump's lifecycle.
- **Graduation, DEX liquidity and LP locking:** WELP does not create or burn a Raydium LP position for Pump-launched tokens. No WELP-controlled migration or permanent LP lock is implemented.
- **Supply and decimals:** the custom Anchor code is local source only. It is gated off until the executable mainnet program, operator enablement and release review are verified; a host Rust build is not an SBF artifact or audit.
- **Fixed supply controls:** the custom program source is being hardened to create a fixed mint and revoke mint authority, but it is not enabled or deployed. Pump tokens follow Pump's own program rules.
- **Anti-bot and per-wallet limits:** WELP does not currently enforce custom launch-time wallet caps or anti-sniping controls.
- **Social metadata:** optional HTTPS website, X and Telegram links are included in Pump launch metadata. The WELP token image remains the default image; creator image upload is not provided.
- **Comments and community chat:** not provided.
- **Holder concentration charts:** no WELP holder-distribution chart is provided; do not interpret an aggregate holder count as a distribution.
- **Charts:** the app embeds DexScreener's hosted chart for the highest-liquidity Solana pair returned for a mint. WELP does not synthesize OHLC candles from a single price snapshot. Signals separately use GeckoTerminal OHLCV plus Jupiter fee-bearing quotes.
- **Transaction history:** the portfolio view reads transactions for a connected public wallet; it is not a token-specific live buy/sell/migration ledger.
- **Discovery filters:** the market board filters and sorts only on fields returned by its live provider. Creation time, bonding progress and social engagement are not shown without verified feeds.
