# WELP UP — Stage 1 system blueprint

**Revision:** 13 December 2026  
**Target:** cross-device, non-custodial Solana launchpad using Meteora Dynamic Bonding Curve and DAMM v2.

## 1. Runtime architecture

- **Frontend:** Next.js / React / TypeScript with Wallet Standard and Trust Wallet support.
- **Protocols:** already-deployed Meteora DBC program `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN` and DAMM v2. Stage 1 does not deploy a custom Rust program.
- **Public config:** `src/config/launchpad.ts` contains `ACTIVE_CLUSTER = 'devnet'`, empty cluster-specific DBC config fields until verified, and the public partner fee-claimer address.
- **RPC:** existing server-side Helius endpoint/key names; browser transaction builders use the matching public cluster endpoint. No new secrets.
- **Metadata:** existing Pinata credential signs a short-lived upload URL and pins token metadata JSON.
- **Pool reader:** validates DBC PoolConfig ownership/layout/profile and discovers associated VirtualPool accounts.
- **Detail reader:** calculates Q64.64 spot price and FDV, reads reserves and accrued fee fields, parses successful swaps and reconciles vault balance deltas.
- **Candle reader:** aggregates actual successful trades into OHLCV intervals. Empty history remains empty.
- **Fee UI:** displays on-chain creator, partner and protocol fee accumulators and exposes claims only for the matching on-chain authority.
- **Wallet portfolio:** reads owner SOL and SPL/Token-2022 token accounts, with DBC prices when a supported pool exists.

## 2. Target launch economics

- 35 SOL DBC quote-reserve graduation threshold.
- 0.01 SOL pool creation fee; Meteora program's partner/protocol allocation is 0.009/0.001 SOL.
- Exponential base fee starts at 20%, reduction factor 247 over 120 one-slot periods, ending near 0.9945%.
- QuoteToken fee collection; creator/partner split 50/50 of the applicable DBC fee share.
- Intended DAMM v2 permanent liquidity allocation 50% creator / 50% partner.

These are targets until the corresponding on-chain PoolConfig is created and decoded on the selected cluster.

## 3. Transaction safety invariants

1. Use the connected wallet as transaction payer and signer.
2. Build create/first-buy, DBC swaps, claims or migration through the official Meteora SDK.
3. Derive and validate the corresponding DAMM v2 pool before post-graduation trades.
4. Generate temporary mint/config/position signers in memory only; never write secrets to disk or Git and clear secret bytes after use.
5. Set the fee payer and fresh blockhash; simulate the exact prepared transaction before any wallet prompt.
6. Confirm the signature and re-read resulting mint, pool, fee and position accounts.
7. Refuse to label a pool as permanently locked unless the DAMM v2 Position and NFT custody checks pass.
8. Do not retry an uncertain transaction without first reconciling its signature and on-chain state.

## 4. Current certification boundary

The transaction builders and connected-wallet paths are implemented, but the live Devnet lifecycle has not been certified while no verified `DEVNET_DBC_CONFIG` is available. The Devnet script uses an ephemeral in-memory payer and records real faucet/RPC responses. It must execute a real create/atomic-first-buy/buy/sell/creator-claim/partner-claim/API/candle/migration-readiness sequence before the project reports full certification.

## 5. Responsive requirements

- iPhone 8: 375 × 667 CSS pixels.
- Small laptops: 1024–1366 px.
- Desktop: 1440 px and wider.
- The Rewards admin card must stay readable and operable at the 375px target. Real Trust Wallet iOS DApp-browser validation is separate from browser viewport emulation.