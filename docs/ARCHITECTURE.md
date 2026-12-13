# WELP UP launchpad architecture

**Updated:** 13 December 2026.

## System map

- **Frontend:** Next.js, React, TypeScript and existing Solana Kit / Wallet Standard adapter.
- **Public configuration:** `src/config/launchpad.ts`, containing only public keys and target profile values.
- **RPC:** server-only Helius JSON-RPC helper, HTTPS-only. No database or external indexer is a source of truth for the first release.
- **SOL/USD reference:** public DEX Screener WSOL pairs, selecting the deepest valid pair and supporting either WSOL base or quote orientation.
- **Token identity:** Helius DAS `getAssetBatch` for the discovered DBC mint addresses; missing metadata falls back to the mint address.
- **Metadata storage:** Pinata public IPFS pin API using the existing server-only JWT.
- **State:** Meteora DBC PoolConfig, VirtualPool, mint, token accounts and parsed transaction state returned by Solana RPC.

## Request flow

1. `/api/pools` verifies the configured PoolConfig, discovers matching DBC pool accounts and reads mint supply.
2. DBC pool telemetry decoder verifies Meteora program ownership, account discriminator, config association and account layout.
3. Spot price is derived from the Q64.64 square-root price with integer arithmetic. FDV uses total mint supply; quote-reserve progress uses the configured quote threshold.
4. Token details read recent signatures and parsed transactions, then reconcile pre/post base and quote vault token balances to determine actual buy/sell deltas.
5. The frontend uses only returned chain data; missing RPC fields remain unavailable.
6. The portfolio uses the connected public wallet address to read SOL and SPL/Token-2022 token accounts, filtered to mints discovered from the configured DBC PoolConfig.

## Wallet and signing boundaries

The browser wallet remains the signing authority. Server API routes do not receive seed phrases, wallet private keys or partner private keys. Metadata uploads are the only write operation in the server runtime, and they write to public IPFS rather than Solana. The current implementation has no DBC create/swap/claim/migrate transaction builder enabled.

## Release status

Read-only chain data and token metadata preparation are implemented. The SDK transaction bridge, full Devnet lifecycle, actual PoolConfig economics validation and DAMM v2 permanent-lock verification remain release gates.
