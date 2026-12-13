# WELP UP vault threat model

**Updated:** 13 December 2026  
**Status:** source implementation in progress; not deployed to Devnet/Mainnet and not independently audited. Automated swaps and deposits from the website remain disabled.

## Security goals

- Keep the user's primary wallet key outside the agent and vault program.
- Require explicit owner signature for SOL deposits and withdrawals.
- Price shares against current accounted assets and outstanding shares.
- Preserve rent and prevent legacy direct-amount withdrawals bypassing share accounting.
- Let the owner configure/revoke one delegated executor without exposing private keys.
- Store per-trade, per-day and slippage limits on-chain before any future trading instruction.
- Keep trading, settlement and fee movement fail-closed until verified CPI and accounting paths exist.

## Accounts and authority

| Actor/account | Authority |
|---|---|
| Owner wallet | Signs deposit, share redemption, pause/resume, executor configuration and revocation |
| Vault PDA | Holds SOL and records accounted assets/share supply |
| ExecutorPolicy PDA | Records executor public key and configured limits; contains no private key |
| Executor key | Intended future caller for narrow trade instruction; currently cannot trade |
| Bot registry/user slot | Metadata and per-bot state; neither grants swap authority alone |
| Jupiter/token programs/RPC | External dependencies; untrusted until account and balance checks are implemented |

PDA derivations:
- Vault: `[b"vault-v1", owner]`
- Executor policy: `[b"executor-policy-v1", vault]`
- User slot: `[b"user-slot-v1", owner, bot_account]`
- Bot registry: `[b"bot-registry-v1", creator, bot_account]`

## Current mitigations in source

1. **Unauthorized withdrawal:** share redemption requires the vault owner signer and matching vault PDA; legacy direct-amount withdrawal returns an error.
2. **Share-price manipulation:** shares use current accounted assets/outstanding shares with checked arithmetic and consistency invariants.
3. **Executor key misuse:** policy configuration is owner-signed, vault-bound and versioned; owner can revoke without executor cooperation.
4. **Excessive values:** max trade is bounded by daily cap; daily cap by accounted assets; max slippage is at most 10%.
5. **Daily reset manipulation:** pure Rust helper resets only when UTC day advances; backward clock movement does not reset spend.
6. **Premature global authority:** global config initialization is disabled until bootstrap authority is pinned.
7. **Unreviewed trading:** `execute_swap` and `settle_exit` return `TradingDisabled`; no Jupiter CPI occurs and no position accounting changes.
8. **Unverified fee movement:** creator fee accrual/claims and bot-creation fee collection return `FeeSettlementDisabled`.
9. **Strategy substitution:** bot registration validates strategy hash and bounded risk settings; owner-signed slots snapshot the registry values. A future swap instruction must enforce them.

## Explicit gaps

- Executor policy is configuration groundwork only. Daily-spend helper is not wired to a swap instruction.
- No Jupiter CPI, SPL-token custody/withdrawal, mint/account validation, exact-next order nonce, fill reconciliation or P&L settlement is active.
- Program ID is a placeholder, not a deployment address.
- SBF/validator transaction tests, fuzzing, independent audit, secure upgrade authority, monitoring and incident response are outstanding.
- Website vault UI must not derive a fundable address or accept deposits.

## Release rule

No Devnet/Mainnet deployment or real-fund acceptance until the program ID is finalized, SBF build and validator tests pass, independent audit is completed, findings are fixed, and upgrade/emergency authorities and recovery procedures are reviewed.
