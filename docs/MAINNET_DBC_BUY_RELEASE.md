# Mainnet WELP pool discovery and DBC trading release

**Production release:** 28 December 2026  
**Deployed SHA:** `9478c4be55c9ee56755af94e4074e3c600b67df1`  
**Mainnet buys:** enabled for verified, non-graduated WELP DBC pools  
**Mainnet sells:** enabled for verified, non-graduated WELP DBC pools  
**Graduated-pool execution:** not enabled by this DBC route

## 1. Verified WELP pool discovery

The Mainnet `/api/pools` endpoint discovers configured WELP partner PoolConfigs and compatible creator-owned WELP configurations. It does not accept arbitrary mint addresses as a WELP launch. It uses Helius `getProgramAccountsV2` cursor pagination to locate candidate Meteora DBC PoolConfigs whose fee claimer matches the published WELP partner address and whose quote mint is WSOL.

Each candidate is decoded and validated against the pinned Meteora SDK and expected WELP profile, including:
- Meteora DBC program ownership, discriminator and account layout.
- Configured WELP fee-claimer and quote mint.
- Supported Blitz/Titan curve and supply profile.
- Fee schedule, migration threshold, pool-creation fee and LP distribution settings.
- Creator relationship and relevant mint/pool data.

The pool directory then paginates every verified config, decodes its related VirtualPool accounts and reports source-backed token metadata, reserves, curve price, progress, fee state and parsed trading activity. The endpoint reports operational only if config discovery and pool pagination complete. A provider error or interrupted scan must yield an explicit incomplete/unavailable response, never a fabricated empty market or partial fee ledger.

## 2. Mainnet DBC trade scope

The `/trade` terminal is limited to pools in the complete verified WELP directory. Before preparing a trade, the builder rechecks:
- The connected wallet is on Solana Mainnet Beta.
- The pool belongs to a verified WELP PoolConfig and the selected mint.
- The pool has not migrated out of DBC.
- The pool/config uses the expected WELP partner fee-claimer and WSOL quote asset.
- The pool, vaults, mint and decimals match live decoded state.
- The mint/freeze authority requirements of the current WELP trade policy pass.

A pool that has graduated or migrated is rejected by the DBC trade route. Its existence in a token history page or external market feed is not a trade route.

## 3. Quote, simulation and wallet approval

Both Mainnet DBC buys and sells are enabled in the current release, but they are not unconditional. For each new transaction:
1. Obtain a fresh Meteora DBC quote for the exact amount and direction.
2. Display the input and expected output assets/amounts.
3. Display minimum output, slippage bound, price impact and quote source/expiry.
4. Include applicable network fee and token-account rent/funding requirements.
5. Build the transaction using the pinned Meteora DBC SDK.
6. Simulate the exact transaction message before the wallet prompt.
7. Request explicit approval from the connected wallet.
8. Confirm the returned signature and read token/SOL balances back to reconcile the result.

If the quote is stale, simulation fails, pool state changes, wallet capability is missing or discovery becomes incomplete, the interface must not ask the user to sign. Do not retry an uncertain transaction until its signature and blockhash status have been inspected.

The DBC trade policy is separate from creator-launch and fee-claim RPC policies. A permitted trade transaction must not be used to relay unrelated instructions or arbitrary programs.

## 4. What is verified — and what is not

A Mainnet Trust Wallet creator launch plus atomic first buy was confirmed on 18 December 2026. That transaction proves the bundled creator-launch/first-buy path for that wallet and device. It does not itself prove the independent follow-up buy route, partial sell, full sell, all wallet integrations or every rejection/timeout case.

The Mainnet buy and sell feature switches are enabled for verified non-graduated WELP pools. The following evidence work remains separate:
- A standalone Mainnet buy receipt with exact token balance reconciliation.
- A partial-sell receipt and output reconciliation.
- A full-sell receipt and output reconciliation.
- Wallet rejection, delayed approval, timeout and uncertain-submission recovery tests.
- Relevant mobile signing checks with another supported wallet/device.

Do not describe broad mobile compatibility or all trade scenarios as certified until those receipts and failure-path tests exist.

## 5. Graduated pools and external market data

WELP currently has no integrated DAMM v2 buy/sell route for graduated pools, and no guaranteed Jupiter Swap API fallback. A route would require a separate venue implementation, quote and instruction validation, exact simulation, wallet review and post-trade reconciliation.

Jupiter Price API v3, DEX Screener and GeckoTerminal integrations are read-only market context. Their prices, pairs, liquidity and OHLCV do not replace the DBC curve price/reserves and are not executable quotes. A missing external route means no supported WELP trade; do not imply otherwise.

## 6. Live production verification — 28 December 2026

Protected workflow [#52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840) deployed source SHA `9478c4be55c9ee56755af94e4074e3c600b67df1` to READY Vercel deployment `dpl_Y4ZHuiwwGrEoic19zdWigtp7A22z`.

At the final API check:
- `/api/status` returned HTTP 200, Mainnet and exact release SHA.
- `/api/pools` returned HTTP 200, `state=operational`, one verified pool, complete cursor pagination/config discovery and no scan errors.
- An earlier discovery request returned 503 because Helius rate-limited an RPC call. The API failed closed and recovered on retry.

This proves the sampled endpoint state at the check, not uninterrupted RPC availability or every transaction/wallet scenario. See [current production status](CURRENT_PRODUCTION_STATUS_2026-12-28.md) and [release gates](RELEASE_GATES.md).
