# WELP UP Documentation

All product documentation describes the current Meteora DBC launchpad, its data sources and its transaction release boundaries.

## Start here

- [Repository README](../README.md) — current product map, architecture and setup.
- [Roadmap](../ROADMAP.md) — shipped read features and remaining release phases.
- [Current limits](../LIMITS.md) — exactly what the application does and does not do.
- [Technical whitepaper v3.0](../WHITEPAPER.md) — in-depth protocol, creator journey, fee economics, claim permissions, trading, graduation, risks and glossary.
- [Current Production verification — 28 December 2026](CURRENT_PRODUCTION_STATUS_2026-12-28.md) — exact release SHA, deployment and live API evidence.
- [Build blueprint](../WELPUP_BUILD_BLUEPRINT.md) — runtime and data invariants.

## Application and protocol

- [Architecture](ARCHITECTURE.md) — data sources, wallet and server boundaries.
- [Meteora DBC integration](METEORA_DBC_INTEGRATION.md) — PoolConfig validation, pool decoding, fee state and graduation reads.
- [Mainnet discovery and DBC trading](MAINNET_DBC_BUY_RELEASE.md) — verified discovery, quote-first buys/sells and remaining device/receipt checks.
- [Mainnet fee claims](MAINNET_FEE_CLAIMS_RELEASE.md) — separate creator, platform pool-creation and partner trading-fee permissions.
- [Buyback & Burn](BUYBACK_AND_BURN.md) — BLITZ/TITAN 25% creator and WELP fee-share allocations, accounting policy and Mainnet release gates.
- [Buyback & Burn — Full Cost, Devnet and Mainnet Release Plan](BUYBACK_AND_BURN_DEVNET_COST_AND_RELEASE_PLAN.md) — 5,000+ word engineering, expense and release specification.
- [Devnet market data](DEVNET_MARKET_DATA.md) — isolated Devnet coin discovery, chart endpoints, certified test-token scope and graduated-history limitations.
- [Funded Devnet migration test](DEVNET_FUNDED_MIGRATION_TEST.md) — why the final Blitz migration test was run, its verified DAMM v2 positions, and the remaining Titan/Mainnet gates.
- [Mainnet launch tiers](LAUNCH_TIERS.md) — Blitz 35 SOL FDV and Titan 85 SOL FDV, supply feasibility and Mainnet gates.
- [Mainnet configuration terminal](MAINNET_CONFIG_TERMINAL.md) — read-only Mainnet status and live rent/fee planning for Blitz and Titan.
- [Release gates](RELEASE_GATES.md) — security and Devnet evidence required before transactions are enabled.
- [Production readiness](PRODUCTION_READINESS.md) — environment and deployment checks.
- [Vercel deployment runbook](VERCEL_DEPLOYMENT_RUNBOOK.md) — existing Preview/Production deployment and smoke checks.
- [UX system](FULL_SITE_UX_SYSTEM.md) — responsive behavior, content hierarchy and accessibility.

## Growth and commercial operations

- [Growth playbook](GROWTH_PLAYBOOK.md) — positioning, creator segments, acquisition funnel, 30-day plan and claim rules.
- [Founding Creator Programme](FOUNDING_CREATOR_PROGRAM.md) — cohort offer, qualification, delivery stages and responsibilities.
- [Creator outreach playbook](CREATOR_OUTREACH_PLAYBOOK.md) — individual X/Telegram outreach, follow-ups and discovery-call structure.
- [Referral and launch-partner programme](REFERRAL_PARTNER_PROGRAM.md) — proposed referral economics and activation gates; not yet implemented.
- [Revenue model and KPI scorecard](REVENUE_MODEL_AND_KPI_SCORECARD.md) — fee formulas, sensitivity scenarios and business metrics.
- [Creator pipeline CSV template](CREATOR_PIPELINE_TEMPLATE.csv) — importable prospect tracker. Store only necessary business-contact data and respect opt-outs.

## User disclosures

- [Terms](../TERMS.md)
- [Privacy policy](../PRIVACY.md)

A documented target or passing test is not proof that a PoolConfig is initialized, a transaction can execute or a DAMM v2 liquidity position is permanently locked. Growth documents do not override product release gates or authorise financial promotions, referral payouts or Mainnet transactions.
