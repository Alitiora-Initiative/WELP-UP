# WELP UP — Technical Whitepaper

**Product:** non-custodial Solana Meteora Dynamic Bonding Curve launchpad  
**Current release:** Mainnet pool discovery, creator-owned DBC launch flow, partner PoolConfig administration and staged WELP trading terminal

## 1. Overview

WELP UP is a focused interface for discovering and inspecting Meteora Dynamic Bonding Curve (DBC) pools. It exposes pool state, reserves, price data, parsed swap history, token authorities, accrued fee telemetry and wallet-owned token balances. Creator metadata can be prepared and published to public IPFS.

Creator-owned Mainnet PoolConfig setup and DBC pool creation with an optional first buy are implemented on the current feature branch through live quotes, exact-message simulation and explicit Wallet Standard approval. The first-buy field is blank by default; a blank value creates the DBC pool without a purchase, while a positive creator-selected amount uses Meteora's atomic pool-plus-first-buy path. The 18 December 2026 Mainnet creator launch receipt is preserved as historical evidence: it included the amount selected for that earlier launch, 0.000123 SOL, and the actual net wallet debit was 0.0262512 SOL. That historic purchase is not a required or default amount for future launches. The `/admin` route remains a read-only receipt and expense record for the finalized, immutable shared Blitz/Titan PoolConfigs. Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools, with live quote, simulation and wallet approval. Original creators can claim eligible DBC trading fees from verified, non-migrated WELP pools; general partner claims remain restricted to the exact one-pool admin pilot. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) for the full evidence boundary.

A funded Blitz migration was subsequently completed on Solana Devnet in GitHub Actions run [#50061480027](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027). The existing test pool had 14.617236933 SOL against its 14.617236932 SOL threshold, so no further buy was required. The resulting DAMM v2 pool and two positions were read back; permanent-lock fields were observed, with zero unlocked and zero vested liquidity. This is Devnet-only evidence for one Blitz test pool. It does not verify Titan or Mainnet migration and therefore does not enable Mainnet DAMM v2 migration or LP claims. Mainnet DBC buys/sells and original-creator DBC fee claims are separate capabilities with their own source gates.

## 2. Protocol relationship

Meteora's deployed DBC program is the source of bonding-curve pool state. DAMM v2 is the migration destination. WELP reads the configured PoolConfig and its associated VirtualPool accounts; it does not replace Meteora's protocol with a custom WELP curve program.

A DBC migration flag is not proof of a permanent liquidity lock. WELP has now completed one funded Blitz migration on Devnet and read back its DAMM v2 pool plus two positions, observing permanent-lock fields and zero unlocked/vested liquidity. That is evidence for that single Devnet test pool only; it does not prove the state of any Mainnet position. Position and escrow accounts must be independently decoded on each network before making network-specific ownership or lock claims.

## 3. Application architecture

The browser connects through Solana Kit and Wallet Standard. The server reads Solana state using Helius RPC and Helius DAS. SOL/USD is a public reference value derived from a valid WSOL pair. Pinata provides public IPFS storage for creator images and metadata JSON.

The current read model does not require an application database. Provider or account failures result in unavailable/unknown states rather than fabricated fallback values.

## 4. Creator metadata

The creator studio accepts a token name, ticker, description, logo and optional community links. The server validates metadata and issues a short-lived, size/MIME-restricted Pinata image upload URL. The browser sends the image directly to Pinata, and the server pins the final metadata JSON.

This process prepares metadata only. A public IPFS URI does not create a token mint or DBC pool. The creator launch flow subsequently creates or reuses a creator-owned immutable PoolConfig, then chooses between a DBC pool-only transaction and a DBC pool-plus-optional-first-buy transaction based on the blank-or-positive first-buy input. Each on-chain step has its own live quote and wallet approval.

## 5. Fee and portfolio visibility

The rewards page reads creator, partner and protocol quote-fee accumulators from DBC PoolState. Creator and partner shares accrue during DBC curve trading, independently of graduation. Mainnet DBC creator-fee claims are enabled only for the original on-chain creator of a verified, non-migrated WELP pool, subject to the live authority/balance checks, exact SDK transaction rebuild, simulation, wallet signature and receipt verification. Global partner claims remain disabled apart from the exact one-pool admin pilot. DAMM v2 LP claims are not supported.

The portfolio reads the connected wallet's SOL and SPL/Token-2022 balances and matches token mints against pools discovered under the active WELP PoolConfig. Migrated token USD values remain unavailable until a DAMM v2 price reader is independently verified.

## 6. WELP trading terminal

The trading terminal is intended for coins launched through WELP-UP, not for unrestricted token discovery. Its market universe is the set of pools verified against WELP's Meteora DBC PoolConfig allowlist. This avoids representing an arbitrary mint as a WELP launch.

For a non-migrated pool, the expected execution venue is Meteora DBC. After graduation, DBC swap instructions are no longer the appropriate venue; WELP must use a separately reviewed DAMM v2 path or a valid third-party route such as Jupiter when one exists. An aggregator route is optional, not guaranteed. A coin must not be displayed as sellable merely because its mint appears in a historical launch record.

The Mainnet DBC trading path supports buys and sells only for verified, non-migrated WELP pools. Each transaction must show the exact input/output assets, expected output, minimum output, price impact, slippage tolerance, network/protocol fees, token-account rent if required, venue and quote expiry before wallet approval. Graduated pools require a separately reviewed DAMM v2 swap integration or valid third-party route.

## 7. Transaction safety

The enabled creator launch path uses the intended active cluster and a verified creator-owned PoolConfig; builds either the Meteora DBC pool-initialization instruction alone or the exact SDK pool-initialization-plus-first-buy sequence when a positive amount is supplied; displays live account rent, network fee, WELP launch fee and optional purchase capital; simulates the exact message before requesting a signature; requires explicit wallet approval; confirms the signature and rereads resulting accounts; and treats uncertain submissions as requiring signature inspection before retry. Mainnet DBC buys/sells and original-creator DBC fee claims are separately enabled within verified-pool scope; partner claims remain restricted to the admin pilot, while DAMM v2 migration and LP claims remain disabled.

Pool creation, standalone buy, sell, fee claims and migration are independent release capabilities. The successful Blitz Devnet migration closes only that Devnet migration proof for the tested pool. It does not enable Mainnet DAMM v2 migration or LP claims. Each Mainnet execution path requires its own implementation, adversarial review, release gate and on-chain verification.

## 8. Risks and limitations

Solana transactions are irreversible after finalization. Token metadata may be incomplete or misleading. DBC reserves and spot price can change quickly. RPC responses can be delayed or incomplete. FDV is not circulating market capitalization. Parsed trade history is limited by available transaction data. No interface, provider result or security indicator guarantees a token's value, liquidity or exit.

WELP UP is an early-stage interface and this document is not an investment offer or independent security audit.
