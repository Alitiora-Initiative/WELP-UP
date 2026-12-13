# WELP UP vault architecture

**Updated:** 13 December 2026  
**Status:** Anchor source design and tests only. Not deployed to Devnet/Mainnet, not independently audited and does not execute swaps. Website deposits remain disabled.

## Design

WELP uses an Anchor program with one vault PDA per owner. The owner retains the primary wallet key and explicitly signs vault funding, share withdrawals, policy configuration and executor revocation. A separate public executor key is stored in a per-vault policy account; the program never stores the executor's private key.

## Program-derived accounts

| Account | Seeds | Purpose |
|---|---|---|
| `Vault` | `[b"vault-v1", owner]` | SOL accounting and share supply |
| `ExecutorPolicy` | `[b"executor-policy-v1", vault]` | Delegated executor key and limits |
| `UserSlot` | `[b"user-slot-v1", owner, bot_account]` | Owner-approved per-bot state and strategy/risk snapshot |
| `BotRegistry` | `[b"bot-registry-v1", creator, bot_account]` | Bot metadata; registration does not authorize swaps |
| `GlobalConfig` | `[b"global-config-v1"]` | Reserved singleton; initialization is currently disabled |

## Vault accounting

The vault records owner, available lamports, outstanding shares, lifetime deposit counter, state and creation metadata. Deposits are explicit owner-signed System Program transfers. Shares are priced against current accounted assets and outstanding shares, not lifetime deposits. Arithmetic uses checked operations; inconsistent zero/nonzero asset/share state is rejected. Withdrawals burn shares and return the pro-rata share of accounted SOL while preserving rent reserve. Direct SOL donations are not automatically counted as share-bearing assets.

## Executor policy

The `ExecutorPolicy` PDA stores owner/vault binding, one executor public key, max SOL per trade, max aggregate SOL per UTC day, spend/day index, max slippage, enabled flag, version and bump.

The owner may configure or rotate the executor only when the vault is Active or Paused. The executor cannot equal the owner or zero key. Source validates minimum trade size, per-trade ≤ daily cap ≤ current accounted vault assets and slippage ≤ 1,000 bps (10%). Reconfiguration increments policy version; owner revocation clears the executor/limits and increments version.

A pure Rust authorization helper validates executor identity, enabled state, per-trade size, daily cap and UTC-day rollover. It refuses to reset spend when the observed clock moves backwards.

## Bot registry and user-slot consent

Registration rejects a zero strategy hash, invalid allocation/slippage/fee metadata and a bot identity equal to the creator. Creating a `UserSlot` requires an existing enabled `BotRegistry`. The owner-signed creation snapshots the strategy hash/version and risk settings. A future swap instruction must compare and enforce that snapshot; current `execute_swap` remains disabled.

## Instruction status

| Instruction | Current source state |
|---|---|
| create/fund/withdraw vault | Owner-signed creation, SOL deposit and share redemption implemented in source |
| pause/resume | Owner-only state transitions implemented in source |
| configure/revoke executor policy | Owner-only policy configuration and immediate revocation implemented in source |
| register bot/create user slot | Validates registry metadata and snapshots owner-approved strategy/risk settings |
| execute_swap / settle_exit | Return `TradingDisabled`; no CPI or token movement |
| creator-fee settlement/claim | Return `FeeSettlementDisabled` |
| bot-creation fee collection | Return `FeeSettlementDisabled` |
| legacy withdraw | Returns `LegacyWithdrawDisabled` |
| legacy executor setters | Return `ExecutorPolicyRequired` |
| initialize_global_config | Disabled until deployment-specific bootstrap authority is pinned |
| legacy initialize | Disabled because cap arguments were not persisted/enforced |

## What remains before delegated trading

1. Pin deployment-specific bootstrap authority and upgrade/emergency authority.
2. Enforce the user-slot strategy hash/version and registry risk limits in the future swap path.
3. Implement narrow Jupiter CPI with strict program, account-meta, token-account owner/mint, mint allowlist and pre/post balance checks.
4. Consume executor policy atomically: exact-next nonce, per-trade cap, daily cap, available balance, slippage and policy version.
5. Derive realized P&L from reconciled on-chain fills, never caller-supplied profit.
6. Add local-validator, fuzz/property/invariant and adversarial account-composition tests.
7. Complete independent Solana/Anchor audit and remediate findings.

## Build and release

The checked-in Anchor.toml targets localnet. The program ID is a placeholder. No Devnet/Mainnet deployment is approved. Do not derive a fundable address or send SOL to this source. The website vault funding UI remains disabled.

Use the pinned Anchor 0.30.1 / Solana 1.18.26 CI toolchain for builds and SBF-backed ProgramTest. A host-only unit test does not replace an SBF integration test or independent audit.
