# WELP UP — current launchpad system blueprint

**Revision:** 13 December 2026  
**Target:** cross-device, non-custodial Solana launchpad and DBC trading terminal.

## 1. Runtime architecture

- **Frontend:** Next.js / React / TypeScript, existing Solana Kit Wallet Standard provider, responsive dark terminal.
- **Public config:** `src/config/launchpad.ts` contains non-secret DBC PoolConfig and partner fee claimer addresses; they default to empty strings.
- **RPC:** server-only Helius helper uses existing `HELIUS_RPC_URL` / `HELIUS_API_KEY`; no new environment secret names.
- **Storage:** no application database. Solana RPC is the source of truth for pool state, reserves and recent transactions. Pinata stores creator image/metadata JSON via the existing `PINATA_JWT`.
- **Pool reader:** verifies PoolConfig account ownership and data layout; discovers VirtualPool accounts by program ID, config offset and expected account size.
- **Detail reader:** fetches recent signatures and parsed transactions, reconciles pre/post vault token balances, gets mint authority and largest token accounts.
- **Pricing:** Q64.64 sqrt price and base/quote decimals with integer arithmetic. Mint total supply produces FDV; quote reserve produces migration progress.
- **Fee view:** reads creator, partner and protocol quote-fee accumulators directly from DBC state.
- **Wallet portfolio:** reads owner SOL and SPL/Token-2022 token accounts, then maps them against pools under the configured config.
- **Transactions:** disabled until an audited SDK bridge and full Devnet lifecycle pass. No server signer.

## 2. Data invariants

1. Never fabricate a token, price, reserve, balance, trade, candle, fee accrual or migration state.
2. Never infer a permanent LP lock from the DBC migrated flag.
3. Show unavailable/unknown when a secret, RPC response, mint account or DAMM v2 position is missing.
4. Keep raw on-chain quantities as integers; convert to decimal strings only for display.
5. Do not label total-supply valuation as circulating market capitalization.
6. Reconcile trades from pool-vault pre/post token-balance changes and exclude failed transactions.
7. Cache pool read routes for five seconds with a ten-second stale-while-revalidate window.

## 3. Transaction invariants for the later SDK bridge

1. Use only the connected wallet for transaction payer and user approvals.
2. Create temporary mint keypairs in browser memory only; wipe secret bytes after use.
3. Simulate the exact serialized message before asking the wallet to sign.
4. Verify cluster, PoolConfig, quote mint, decimals, fee schedule, pool account, minimum output and slippage.
5. Confirm the signature and reread resulting mint, pool, fee and position accounts.
6. Do not silently retry an uncertain transaction; reconcile its signature and chain state first.

## 4. Release gate

The SDK path must pass production dependency audit, Snyk/secret scan, typecheck, tests, build, Devnet create/first-buy/buy/sell/claim/migration lifecycle and DAMM v2 position/lock verification before any transaction control is enabled.
