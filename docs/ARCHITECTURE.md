# WELP UP launchpad architecture

**Updated:** 14 December 2026.

## System map

- **Frontend:** Next.js, React, TypeScript and existing Solana Kit / Wallet Standard adapter.
- **Public configuration:** `src/config/launchpad.ts`, containing only public keys and target profile values.
- **RPC:** server-only Helius JSON-RPC helper, HTTPS-only. No database or external indexer is a source of truth for the first release.
- **SOL/USD reference:** public DEX Screener WSOL pairs, selecting the deepest valid pair and supporting either WSOL base or quote orientation.
- **Token identity:** Helius DAS `getAssetBatch` for the discovered DBC mint addresses; missing metadata falls back to the mint address.
- **Metadata storage:** Pinata public IPFS pin API using the existing server-only JWT.
- **State:** Meteora DBC PoolConfig, VirtualPool, mint, token accounts and parsed transaction state returned by Solana RPC.
- **Operator test runner:** a manual GitHub Actions workflow uses the existing `DEVNET_TEST_KEYPAIR` secret for isolated Devnet certification; this key is not exposed to Next.js API routes or browser code.

## Request flow

1. `/api/pools` verifies the configured PoolConfig, discovers matching DBC pool accounts and reads mint supply.
2. DBC pool telemetry decoder verifies Meteora program ownership, account discriminator, config association and account layout.
3. Spot price is derived from the Q64.64 square-root price with integer arithmetic. FDV uses total mint supply; quote-reserve progress uses the configured quote threshold.
4. Token details read recent signatures and parsed transactions, then reconcile pre/post base and quote vault token balances to determine actual buy/sell deltas.
5. The frontend uses only returned chain data; missing RPC fields remain unavailable.
6. The portfolio uses the connected public wallet address to read SOL and SPL/Token-2022 token accounts, filtered to mints discovered from the configured DBC PoolConfig.


## Isolated Devnet certification workflow

The manual Stage 1 workflow is separate from the public Next.js runtime. It checks that `ACTIVE_CLUSTER` is fixed to Devnet and `MAINNET_DBC_CONFIG` remains empty, loads the persistent Devnet test signer from the existing GitHub Actions secret, and waits for at least 0.05 Devnet SOL. The signer private bytes are kept in memory and zeroed before the process exits.

Before paying to create a PoolConfig, the runner validates an address already stored in `DEVNET_DBC_CONFIG`; if it is blank, it searches recent confirmed transactions for the test signer and recovers a matching Meteora PoolConfig. The account must have the DBC program owner and canonical PoolConfig discriminator, then pass the SDK-decoded fee claimer, quote mint, DAMM v2 option, fee schedule, disabled dynamic-fee initialized byte, creation-fee, migration-threshold and quote-fee checks. The runner creates a config only when no matching recent account can be found.

After config verification, Stage 1 tests the first-buy pool creation, a follow-up buy, a token sell, partner/creator quote-fee claims, live pool APIs and independent price/FDV/progress math. It builds a DAMM v2 migration transaction but never submits it. On success, it commits only the verified public Devnet config address to `main`; the Mainnet config and Mainnet partner-claimer constant remain untouched. The workflow preserves remote branches.

This workflow is an operator test, not a transaction service. It does not enable public pool creation or browser signing, submit Mainnet transactions, or prove post-migration DAMM v2 escrow/LP-lock state.

## Wallet and signing boundaries

The browser wallet remains the signing authority. Server API routes do not receive seed phrases, wallet private keys or partner private keys. Metadata uploads are the only write operation in the server runtime, and they write to public IPFS rather than Solana. The current implementation has no DBC create/swap/claim/migrate transaction builder enabled.

## Release status

Read-only chain data and token metadata preparation are implemented. The SDK transaction bridge, full Devnet lifecycle, actual PoolConfig economics validation and DAMM v2 permanent-lock verification remain release gates.
