# WELP UP — Launchpad System Blueprint

**Product:** Solana Meteora Dynamic Bonding Curve launchpad  
**Current cluster:** Devnet  
**Current mode:** on-chain reads and creator metadata preparation; transaction submission disabled.

## Runtime architecture

- Next.js, React and TypeScript provide the launchpad interface.
- Solana Kit and Wallet Standard provide the browser wallet connection.
- `src/config/launchpad.ts` controls the active cluster, public DBC PoolConfig addresses and public fee-claimer address.
- Server-side Helius JSON-RPC reads use the existing `HELIUS_RPC_URL` / `HELIUS_API_KEY` secrets.
- Helius DAS supplies display metadata for the actual DBC mint accounts.
- DEX Screener supplies a reference SOL/USD mark; unavailable prices remain unavailable.
- Pinata receives creator images through a short-lived signed upload URL and stores metadata JSON using server-side `PINATA_JWT`.
- Solana RPC is the source of truth for pool accounts, reserves, authorities, signatures and fee accumulators. No application database is required for the current read model.

## Core invariants

1. Only discover pools associated with the verified active PoolConfig and Meteora DBC program.
2. Validate account owner, discriminator, layout and configured address before decoding.
3. Never fabricate a token, price, reserve, balance, trade, candle, fee accrual or migration status.
4. Store and calculate raw on-chain quantities as integers; format only at the UI boundary.
5. Label total-supply valuation as FDV, not circulating market capitalization.
6. Parse trades from confirmed transaction data and reconcile vault token-balance deltas.
7. Keep migrated DAMM v2 position and liquidity-lock status unverified until the resulting accounts are decoded.
8. Keep wallet signing user initiated and tied to the active network.
9. Do not add server-side signing keys, seed phrases, delegated execution, AI analysis or vault custody to this product.
10. Fail closed when RPC, configuration, transaction simulation or account verification is unavailable.

## Future transaction contract

A future transaction feature must be implemented against Meteora's deployed DBC/DAMM protocol and the intended cluster. Before wallet approval, display the transaction's instructions, payer, network, token mints, amounts, protocol fees, slippage and minimum output. Simulate the exact message, require explicit wallet signing, reconcile the signature and reread resulting accounts. An uncertain submission must be reconciled before any retry.

Pool creation, first-buy, swaps, claims and migration are separate release capabilities. Passing one gate does not enable the others.
