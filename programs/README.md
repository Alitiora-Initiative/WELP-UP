# On-chain programs

The programs tree contains Anchor source and tests for vault and launchpad/treasury-related work. Source, IDLs or local test success are not proof of deployment.

## Current status

- No verified production WELP vault program is enabled to accept deposits.
- No production WELP-owned bonding curve or buy/sell/escrow/refund/graduation system is enabled.
- No active on-chain WELP treasury fee settlement or 60/40 epoch release is established.
- Automated execution and fee claims must remain disabled.
- Never send funds to a sample program ID or derive a payment PDA from an unverified ID.

## Development

Install the pinned Rust/Anchor/Solana toolchain used by CI and run the corresponding cargo fmt, cargo clippy and cargo test commands for vault, vault-checks and launchpad crates. Host-only integration-test compilation is a separate CI check. SBF build, deployment, independent audit, program-ID verification, upgrade authority review and Mainnet account reconciliation are separate release gates.
