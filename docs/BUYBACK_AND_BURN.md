# WELP-UP Buyback & Burn — BLITZ and TITAN

**Status:** versioned configuration, fee-share accounting and an isolated Devnet acceptance runner are committed. The manual Devnet workflow has not yet produced a successful on-chain acceptance receipt. Mainnet buyback execution remains disabled.

## Approved version-1 economics

BLITZ and TITAN receive separate pool-level Buyback & Burn settings. Each pool defaults to disabled and can only opt in explicitly.

The current Meteora DBC gross trading-fee split is 40% to the original creator, 40% to the WELP partner and 20% to Meteora. Version 1 allocates 25% of each party's own fee share to buyback:

| Recipient | Existing share of gross DBC fees | Buyback allocation from its share | Equivalent share of gross DBC fees |
|---|---:|---:|---:|
| Creator | 40% | 25% | 10% |
| WELP partner | 40% | 25% | 10% |
| Meteora | 20% | 0% | 0% |
| **Total directed to buyback** | | | **20%** |

This does not introduce a new buyer/seller tax and does not alter Meteora's fee split. The creator and WELP partner remain independent contributors. Neither party funds the other's contribution.

All purchased tokens are intended to be burned (10,000 BPS / 100%). The version-1 execution mode is manual wallet approval. There is no pooled WELP wallet, hidden server signer, key handling or automatic background transfer.

## Configuration contract

`lib/launchpad/buyback-and-burn.ts` defines a versioned, strict configuration for both launch tiers:

- `enabled`: false by default for both BLITZ and TITAN.
- `creatorAllocationBps`: 2,500.
- `partnerAllocationBps`: 2,500.
- `burnPurchasedTokensBps`: 10,000.
- `executionMode`: `manual-wallet-approval`.

The validator rejects additional fields, unsupported versions, altered allocation percentages and a tier mismatch. Changing version-1 economics requires an intentional new policy version.

This configuration is separate from Meteora's immutable DBC PoolConfig. It must not be injected into or represented as a Meteora PoolConfig field. Pool-level persistence and creator-facing controls are a subsequent UI/storage task.

## Accounting policy

All amounts use integer lamports. For each pool and each contributor, the caller must supply data verified from Solana:

- Cumulative fee share earned since the pool opted into Buyback & Burn (including prior fee claims plus currently accrued fees).
- Cumulative SOL principal used by confirmed buyback swaps for that contributor.
- The contributor's current on-chain claimable fee share.
- A per-transaction maximum spend and minimum execution threshold.

The policy calculates:

`target = floor(lifetime fee share earned × 2,500 / 10,000)`

`remaining = target − verified buyback SOL principal already spent`

`eligible now = min(remaining, current claimable fee share, per-transaction maximum)`

It rejects non-canonical lamport values, u64 overflow, impossible claimable balances and receipts that exceed the contributor's allocation. The policy is only an arithmetic boundary; it does not claim funds or prove the caller's RPC data. Production callers must verify fee-claim history and buyback receipts on-chain, keyed by pool, tier and contributor, and use an opt-in activation slot so pre-opt-in activity is not misrepresented.

## Mainnet release boundary

`src/config/launchpad.ts` adds independent, false-by-default gates for the overall feature, creator source, WELP partner source and both tiers. These are separate from the existing general partner-fee-claim flag. This work does not enable general partner trading-fee claims or bypass the existing one-pool pilot.

The isolated Devnet acceptance runner is now part of the feature branch. It creates fresh test-only BLITZ and TITAN configs/pools, records separate creator and partner Memo opt-ins, claims the measured post-opt-in fee shares, and builds an ExactOut DBC purchase plus SPL BurnChecked transaction. It has not yet been executed against Devnet and must not be described as passed. The detailed cost model and release plan are in BUYBACK_AND_BURN_DEVNET_COST_AND_RELEASE_PLAN.md.

The following production integration and release work remains:

1. Exact SDK-built creator/partner fee claim with live capped claim amount.
2. Exact-output DBC buy with maximum SOL input no greater than the confirmed claim proceeds and configured outstanding allocation.
3. Verified `BurnChecked` for precisely the purchased token amount from the same wallet's token account.
4. One strict, dedicated RPC policy that admits only the exact expected claim, buy, burn, account-setup and cleanup instructions, with correct signer, mint, pool, vaults, amount limits and instruction order.
5. Confirmed receipt read-back for SOL input, token output and burn amount/supply change; idempotency and unknown-submission recovery.
6. Devnet tests for both BLITZ and TITAN, wallet/device checks, independent review, then one small owner-approved Mainnet receipt.

The current general partner claim relay accepts only its previously reviewed claim-only shape. It must not be loosened or reused for an arbitrary claim-plus-swap-plus-burn transaction. The new transaction shape needs its own policy and route.

Until those steps are completed and the owner authorises the release, the UI must not offer an executable Mainnet buyback or claim that any tokens have been bought or burned. Existing Mainnet fee claims, DBC trading, PoolConfigs and graduation settings remain unchanged.
