# WELP UP — Technical Whitepaper

**Product:** non-custodial Solana Meteora Dynamic Bonding Curve launchpad  
**Current release:** Mainnet pool discovery, creator-owned DBC launch flow, partner PoolConfig administration and staged WELP trading terminal

## 1. Overview

WELP UP is a focused interface for discovering and inspecting Meteora Dynamic Bonding Curve (DBC) pools. It exposes pool state, reserves, price data, parsed swap history, token authorities, accrued fee telemetry and wallet-owned token balances. Creator metadata can be prepared and published to public IPFS.

Creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled in code after live cost quotes, exact-message simulation and explicit Wallet Standard approval. The partner-only `/admin` route is now a read-only receipt and expense record for the finalized, immutable shared Blitz/Titan PoolConfigs; it does not initialize configs or launch tokens. The first successful real-device Mainnet launch has not yet been independently recorded. The `/trade` route remains an interface preview: it does not fetch executable swap quotes or submit Mainnet trades. Mainnet swaps, DBC fee claims and DAMM v2 migration submission remain disabled.

## 2. Protocol relationship

Meteora's deployed DBC program is the source of bonding-curve pool state. DAMM v2 is the migration destination. WELP reads the configured PoolConfig and its associated VirtualPool accounts; it does not replace Meteora's protocol with a custom WELP curve program.

A DBC migration flag is not proof of a permanent liquidity lock. The resulting DAMM v2 pool, position and escrow accounts must be independently decoded before ownership or lock claims are made.

## 3. Application architecture

The browser connects through Solana Kit and Wallet Standard. The server reads Solana state using Helius RPC and Helius DAS. SOL/USD is a public reference value derived from a valid WSOL pair. Pinata provides public IPFS storage for creator images and metadata JSON.

The current read model does not require an application database. Provider or account failures result in unavailable/unknown states rather than fabricated fallback values.

## 4. Creator metadata

The creator studio accepts a token name, ticker, description, logo and optional community links. The server validates metadata and issues a short-lived, size/MIME-restricted Pinata image upload URL. The browser sends the image directly to Pinata, and the server pins the final metadata JSON.

This process prepares metadata only. A public IPFS URI does not create a token mint or DBC pool. The creator launch flow subsequently creates a creator-owned immutable PoolConfig and an atomic DBC pool-plus-first-buy transaction, each with its own live quote and wallet approval.

## 5. Fee and portfolio visibility

The rewards page reads creator, partner and protocol quote-fee accumulators from DBC PoolState. Creator and partner shares accrue during DBC curve trading, independently of graduation. Mainnet fee-claim transactions are not enabled, so displayed balances are accrued telemetry, not proof that a claim can currently be submitted or withdrawn.

The portfolio reads the connected wallet's SOL and SPL/Token-2022 balances and matches token mints against pools discovered under the active WELP PoolConfig. Migrated token USD values remain unavailable until a DAMM v2 price reader is independently verified.

## 6. WELP trading terminal

The trading terminal is intended for coins launched through WELP-UP, not for unrestricted token discovery. Its market universe is the set of pools verified against WELP's Meteora DBC PoolConfig allowlist. This avoids representing an arbitrary mint as a WELP launch.

For a non-migrated pool, the expected execution venue is Meteora DBC. After graduation, DBC swap instructions are no longer the appropriate venue; WELP must use a separately reviewed DAMM v2 path or a valid third-party route such as Jupiter when one exists. An aggregator route is optional, not guaranteed. A coin must not be displayed as sellable merely because its mint appears in a historical launch record.

The current interface does not quote or submit Mainnet swap transactions. Before swaps are enabled, a separate release must show exact input/output assets, expected output, minimum output, price impact, slippage tolerance, network fee, protocol/venue fee, any WELP fee, token-account rent if needed, selected venue and quote expiry before wallet confirmation.

## 7. Transaction safety

The enabled creator launch path uses the intended active cluster and a verified creator-owned PoolConfig; builds Meteora DBC instructions; displays live rent, transaction fee, first-buy capital and WELP launch fee; simulates the exact message before requesting a signature; requires explicit wallet approval; confirms the signature and rereads resulting accounts; and treats uncertain submissions as requiring signature inspection before retry. Swaps, fee claims and migration remain separate disabled capabilities and must not be enabled merely because creator launch succeeds.

Create-pool, first-buy, buy, sell, fee claims and migration are independent release capabilities. They must not be enabled together merely because one path passes.

## 8. Risks and limitations

Solana transactions are irreversible after finalization. Token metadata may be incomplete or misleading. DBC reserves and spot price can change quickly. RPC responses can be delayed or incomplete. FDV is not circulating market capitalization. Parsed trade history is limited by available transaction data. No interface, provider result or security indicator guarantees a token's value, liquidity or exit.

WELP UP is an early-stage interface and this document is not an investment offer or independent security audit.
