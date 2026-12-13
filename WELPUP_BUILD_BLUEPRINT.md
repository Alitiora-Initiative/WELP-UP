# WELP UP — current system blueprint

**Revision:** 13 December 2026  
**Target:** cross-device browser application for Solana market research, wallet-controlled swaps and a staged Meteora DBC Launch Studio.

## 1. Product contract

WELP UP is a non-custodial interface. It reads public market/on-chain data, evaluates deterministic rules, prepares provider transactions and hands supported transactions to the connected wallet for explicit approval. It is not a custodian, broker, investment adviser, unattended trading daemon or guarantee of transaction execution.

## 2. Runtime architecture

- **Frontend:** Next.js/React/TypeScript, responsive application shell and Solana Kit/Wallet Standard connection.
- **Market data:** Jupiter Tokens API v2 and configured third-party market data; public RPC for on-chain state.
- **Signals:** versioned `welp-market-quality-v2` weighted heuristic from 0–100, an 80-point eligibility floor, separate Watch and Blocked states, and explicit missing-data warnings; scoring never signs or submits.
- **Swap service:** server validates inputs, screening status and WELP-owned referral settings before requesting a Jupiter v2 order. The connected browser wallet signs the exact order transaction. The manual amount has no WELP maximum, but wallet balance, network reserve, u64, slippage and price-impact requirements remain.
- **AI analyst:** one-request read-only market snapshot. No tools, keys or transaction capability.
- **Launch Studio:** main verifies Meteora DBC config and reads pools; no Meteora transaction is enabled in production main. PumpPortal/Pump.fun is a separate legacy provider integration.
- **On-chain programs:** Anchor vault and treasury source is not a deployed production custody/fee system.

## 3. Transaction invariants

1. Never receive or store a user's seed phrase or wallet private key.
2. Bind order/transaction payer to the currently connected wallet.
3. Use exact raw base units and checked integer arithmetic.
4. Fail closed for unknown Webacy results, invalid/expired quotes, unsupported network/account state and missing fee configuration.
5. Show quote amount, route, fee and minimum output before wallet handoff.
6. Never retry an uncertain transaction without reconciliation against its signature and chain state.
7. Do not mark a transaction successful until provider status and Solana signature/account evidence support it.

## 4. Buy sizing

The browser's manual Jupiter swap amount is not capped at 0.02 SOL by WELP. It is an exact user-entered amount, checked against wallet balance plus 0.003 SOL fee reserve and Solana's u64 raw-unit range. Jupiter liquidity and quote availability, Webacy screening, 50-bps dashboard slippage and the 2.5% price-impact check still constrain execution. This is not a bypass of wallet or protocol constraints.

## 5. Meteora DBC design boundary

The production path is read-only: verify PoolConfig ownership/layout/flags and discover actual DBC pools. To move beyond this, the system needs a pinned, clean SDK dependency graph, independent partner-config review, browser-only mint signing, exact transaction simulation, wallet chain verification, full Devnet lifecycle evidence and verified DAMM v2 position locks. A preview build or locally composed transaction is not proof of a successful on-chain launch.

## 6. Release evidence

The current CI contract is npm clean install, ESLint, strict TypeScript, Node regression/security tests, Next.js production build, dependency audit, Rust format/Clippy/unit tests and host integration-test compilation, plus secret scanning. Production release additionally requires preview/provider checks, correct Vercel environment variables, wallet-chain/RPC alignment and operator approval. Passing CI alone does not certify third-party provider availability or real-value on-chain execution.
