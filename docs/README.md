# WELP UP documentation

This documentation describes the Stage 1 Meteora DBC + DAMM v2 launchpad. Read the repository [README](../README.md) first.

## Maintained technical references

- [Architecture](ARCHITECTURE.md) — client, server, Solana programs and trust boundaries.
- [Meteora DBC integration](METEORA_DBC_INTEGRATION.md) — config fields, curve, transaction builders, API reads, fee claims and graduation.
- [Release checks](RELEASE_GATES.md) — required local and CI validation, wallet simulation and Devnet evidence.
- [Dependency security](SECURITY_DEPENDENCIES.md) — supported SDKs, lockfile and audited dependency handling.
- [Vercel operations](VERCEL_DEPLOYMENT_RUNBOOK.md) — existing runtime configuration and safe promotion steps.

Other product-specific docs are kept only when they describe an active Stage 1 surface. Vault program notes, experimental agent runtime plans, abandoned growth proposals and obsolete feature blueprints are not launchpad specifications.

## Status language

- **Configured:** public constants define a target or cluster.
- **Read verified:** the app fetched and decoded the relevant on-chain account.
- **Simulated:** the exact transaction simulation succeeded, but no wallet signature or on-chain transaction is implied.
- **Confirmed:** the transaction was confirmed and the resulting account was re-read.
- **Unverified:** required on-chain evidence is unavailable or incomplete.

A config address, mint address, transaction signature, LP lock or migration result must never be invented to fill a documentation gap.