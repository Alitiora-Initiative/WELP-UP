# Vault and bot program security review

**Updated:** 13 December 2026  
**Review type:** focused internal source review; not an independent audit, deployment approval or custody certification.  
**Reviewed files:** `programs/vault/src/lib.rs`, `programs/vault-checks/src/lib.rs` and related tests.

## Release status

Anchor source includes owner-signed SOL deposit/share redemption and owner-managed executor-policy configuration/revocation. Automated swaps, position settlement, WELP fee movement and autonomous execution remain fail-closed. The program is not deployed to Devnet or Mainnet as an approved product. The website must not accept vault deposits or direct users to sample program IDs.

## Findings and current treatment

| Severity | Area | Finding | Current mitigation / remaining work |
|---|---|---|---|
| Critical | Swap execution | Earlier path did not bind SPL token accounts to declared mints or enforce stored position/slippage limits. | `execute_swap` returns `TradingDisabled`; no CPI occurs. |
| Critical | Legacy withdrawal | Direct-amount withdrawal could change lamports without burning shares or decrementing accounted assets. | Legacy instruction returns `LegacyWithdrawDisabled`; owner-only `withdraw_vault` share redemption is the current source path. |
| Critical | Creator fee claim | Earlier claim could transfer vault lamports without decrementing accounting and proving slot/vault owner consistency. | Claim returns `FeeSettlementDisabled`. |
| Critical | Creator fee accrual | Earlier instruction trusted caller-supplied realized profit without a reconciled position close. | Accrual returns `FeeSettlementDisabled`. |
| High | Exit settlement | Earlier `settle_exit` accepted an arbitrary signer and changed accounting without verified position close. | `settle_exit` returns `TradingDisabled`. |
| High | Executor controls | Legacy `set_executor` / `revoke_executor` were no-op stubs. | Legacy entry points return `ExecutorPolicyRequired`; a new owner-only `ExecutorPolicy` PDA supports configuration, rotation and immediate revocation. |
| High | Spending limits | Executor policy must enforce trade size, daily allowance, current vault assets and slippage. | Source validates maximum trade ≥ 0.001 SOL, maximum trade ≤ daily cap ≤ current accounted assets, and slippage ≤ 1,000 bps. The pure Rust daily-spend helper is tested but not wired into swap execution. |
| High | Global configuration | First caller could initialize singleton authority and fee recipients. | `initialize_global_config` returns `GlobalConfigInitDisabled` until a deployment-specific bootstrap authority is pinned. |
| High | Legacy initializer | Legacy initializer accepted cap arguments that were not persisted. | Legacy `initialize` returns `LegacyInitializeDisabled`; do not claim cap enforcement not present in the account model. |
| High | Bot registry/user-slot consent | Earlier registry did not validate all position/slippage values or bind slots to an enabled registry. | Registration validates strategy hash/allocation/slippage/fee metadata; owner-signed slots require an enabled registry and snapshot strategy/risk settings. Future swap code must still enforce that snapshot. |

## Implemented source controls

- Owner-signed SOL deposit through the System Program transfer CPI.
- Proportional share minting against current accounted assets and share supply, with checked arithmetic and accounting invariants.
- Owner-only share redemption with rent-exemption protection.
- Owner pause/resume.
- Per-vault executor policy PDA with owner/vault binding, versioned rotation, trade/day/slippage limits and immediate revocation.
- Bot registry validation and owner-signed user-slot creation with strategy hash/version and risk-limit snapshots.
- Pure Rust daily-spend helper with per-trade ceiling, daily cap and monotonic UTC-day rollover tests.
- Fail-closed legacy withdrawal/initializer/executor setters, global config initialization, swap, settlement and fee movement.

## Important limitations

The executor policy is not an active trading permission. `execute_swap` still returns `TradingDisabled`; the daily-spend helper is not wired to any fund-moving instruction. No Jupiter CPI or SPL-token transfer path is enabled. The program ID is an undeployed placeholder. SBF builds, validator transaction tests, property/fuzz/invariant tests and independent audit remain release gates.

## Required before any instruction is re-enabled

1. Pin deployment-specific bootstrap authority and upgrade/emergency policy.
2. Enforce stored user-slot strategy hash/version and risk snapshot in every future swap instruction.
3. Implement strict Jupiter CPI account validation and token-account/mint/owner checks.
4. Consume executor policy atomically with exact-next nonce, max trade, daily cap, slippage, available-balance and policy-version checks.
5. Reconcile actual pre/post token balances and derive realized P&L only from verified fills.
6. Add local-validator, adversarial, property, fuzz and invariant tests.
7. Complete independent Solana/Anchor audit and remediate findings.

This is an internal engineering review only. It does not replace external security review or prove deployed-code behavior.
