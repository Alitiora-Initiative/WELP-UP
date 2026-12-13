# WELP UP documentation index

Documentation is maintained against the current Meteora DBC launchpad branch. A documented target is not a live PoolConfig assertion.

## Start here

- [README.md](../README.md): product map, setup and release boundaries.
- [ROADMAP.md](../ROADMAP.md): delivered work and ordered release phases.
- [LIMITS.md](../LIMITS.md): current controls, missing prerequisites and disabled transactions.
- [WHITEPAPER.md](../WHITEPAPER.md): protocol design, economics and risk.
- [WELPUP_BUILD_BLUEPRINT.md](../WELPUP_BUILD_BLUEPRINT.md): runtime architecture and invariants.

## Application architecture

- [ARCHITECTURE.md](ARCHITECTURE.md): read/write boundaries, Helius RPC, wallet control and no-database data flow.
- [METEORA_DBC_INTEGRATION.md](METEORA_DBC_INTEGRATION.md): PoolConfig layout validation, DBC pool decoding, current target profile and release gates.
- [RELEASE_GATES.md](RELEASE_GATES.md): tests and evidence required before transactions are enabled.
- [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md): current environment, deployment and external provider readiness.
- [SECURITY_DEPENDENCIES.md](SECURITY_DEPENDENCIES.md): audited dependency chain, local `bigint-buffer` compatibility fork and its regression/maintenance requirements.

## Other product components

- [AI_AGENT_RUNTIME.md](AI_AGENT_RUNTIME.md): read-only market analyst.
- [WEBACY_INTEGRATION.md](WEBACY_INTEGRATION.md): legacy Jupiter swap token screening.
- [FEES_AND_TREASURY.md](FEES_AND_TREASURY.md): previous WELP treasury policy versus current DBC fee accounting.
- [PUMPFUN_METADATA_SETUP.md](PUMPFUN_METADATA_SETUP.md): retired/legacy PumpPortal flow, distinct from Meteora DBC.
- [PRODUCT_GROWTH_STRATEGY.md](PRODUCT_GROWTH_STRATEGY.md): proposed trust and growth features; plans are not shipped capabilities.
- [VERCEL_DEPLOYMENT_RUNBOOK.md](VERCEL_DEPLOYMENT_RUNBOOK.md): CI, preview and production release process.

## Security and programs

- [programs/README.md](../programs/README.md): Anchor source status.
- [VAULT_PROGRAM_SECURITY_REVIEW.md](VAULT_PROGRAM_SECURITY_REVIEW.md): internal source review, not an independent audit.
- [vault/ARCHITECTURE.md](vault/ARCHITECTURE.md) and [vault/THREAT_MODEL.md](vault/THREAT_MODEL.md): unreleased source designs.

No database, mock pool catalogue or private-key operator service is part of the launchpad read model.


## Current route map

- `/` — DBC launchpad discovery and live pool summary.
- `/coins` — searchable/sortable directory over the same on-chain pool feed (up to the API's 250-pool response cap).
- `/token/[mint]` — read-only token war room with real parsed swap history.
- `/launch` — metadata preparation only; DBC pool creation is not enabled.
- `/rewards` — on-chain fee telemetry plus a partner-only Mainnet DBC PoolConfig initializer while `MAINNET_DBC_CONFIG` is empty; creator/partner fee claims are not enabled.
- `/portfolio` — wallet-derived balances for discovered WELP pools.

Pool creation, swaps, claims and migration remain fail-closed until the SDK dependency/security review, a real Devnet PoolConfig, and complete Devnet transaction simulations are independently verified.
