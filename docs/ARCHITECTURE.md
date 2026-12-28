# WELP UP Application Architecture

**Release boundary — 28 December 2026:** partner DBC trading-fee claims are enabled across verified non-migrated WELP pools in the reviewed source branch, with the configured WELP partner wallet as the only authorised claimant. The source update is pending CI, merge and an explicitly approved protected Production deployment; it is not yet live on `welpup.fun`.

## Product boundary

WELP UP is a non-custodial Solana launchpad interface for discovering Meteora Dynamic Bonding Curve (DBC) pools and preparing creator-owned Mainnet launches. The creator flow can create or reuse an exact immutable PoolConfig and submit one atomic DBC pool-creation plus first-buy transaction after live quotes, simulation and explicit wallet approval. A Trust Wallet Mainnet creator launch and atomic first buy were confirmed on 18 December 2026; its wallet receipt records +133.996229 WLP received for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj`. Mainnet DBC follow-up buys/sells are enabled only for verified, non-graduated WELP pools through quote, simulation and wallet approval. Original-creator DBC fee claims are enabled for verified, non-migrated WELP pools; partner DBC trading-fee claims are enabled for the configured partner wallet across verified, non-migrated pools. WELP platform pool-creation-fee claims are separately enabled across verified pools and can only be manually claimed by the configured platform wallet after wallet approval. The old exact single-pool partner trading-fee pilot is retired in the reviewed source branch; partner trading-fee claims are enabled across verified non-migrated pools for that same configured wallet. DBC PoolConfigs target DAMM v2 with a 50/50 permanent-lock allocation; the published WSOL keeper threshold does not match WELP's custom curve thresholds, so automatic migration is unconfirmed. WELP manual migration submission and position-fee claims remain gated pending separate verification. Graduated-pool swaps are a separate venue integration.

## Market-data provenance

The WELP DBC chart remains derived from parsed on-chain pool transactions. A separate read-only endpoint exposes Jupiter Price API v3, DEX Screener token-pairs and GeckoTerminal pool/OHLCV context only after the WELP pool-detail route verifies the mint. Aggregator data is labelled with its provider and pool, cached server-side, and never overwrites on-chain curve reserves or becomes an executable quote. Stryke is not connected until its exact Solana OHLCV API contract is validated.

## Data flow

1. The browser loads the launchpad discovery or directory page.
2. The server validates the configured DBC PoolConfig and discovers matching VirtualPool accounts from the deployed Meteora DBC program.
3. Pool and mint state are decoded from RPC accounts. Display metadata is fetched for those actual mint addresses.
4. The token detail endpoint obtains recent signatures, parsed transactions, authorities, holders and fee state.
5. Trade direction and amount are derived from pool-vault balance changes. Only parsed chain activity is charted.
6. Portfolio reads the connected wallet's public address and matches its SOL/token accounts against the configured WELP DBC mint set.
7. The creator studio validates token identity, uploads the logo to Pinata and pins public Metaplex metadata.
8. The creator launch client discovers an exact creator-owned PoolConfig, simulates and quotes its setup transaction, then asks the creator's wallet to approve it when needed.
9. The client builds and simulates an atomic Meteora DBC pool + first-buy message, displays the complete cost quote, requests explicit wallet approval and verifies the confirmed pool and mint state.

## Services

- **Helius RPC:** server-side account, transaction and DAS reads. Use `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` only on the server.
- **Creator-launch RPC:** same-origin `/api/creator-launch/rpc` proxy for Mainnet quote, simulation, confirmation and the narrowly validated relay of a fully signed creator transaction. It uses the server-only Helius credential; the wallet alone signs.
- **Solana public RPC:** used for supported public reads and Devnet/browser workflows; no Helius API key is exposed to the browser.
- **Meteora DBC:** deployed program and PoolConfig/VirtualPool state.
- **DAMM v2:** migration destination and position information, shown only when read and decoded.
- **DEX Screener:** keyless SOL/USD reference from a valid WSOL pair.
- **Pinata:** public IPFS image and metadata storage. `PINATA_JWT` stays server-side.

## Trading terminal

The `/trade` interface reads only the verified pool directory returned by `/api/pools`; it is not a general token swap form. A pool must be associated with a decoded WELP PoolConfig and the configured WELP partner fee-claimer before it is listed.

The Mainnet DBC trade path is enabled only for a verified, active, non-migrated WELP VirtualPool. Each buy or sell requires a fresh Meteora DBC quote, exact transaction simulation, explicit wallet approval, confirmation and post-trade balance read-back. A migrated pool is rejected by the DBC route. DAMM v2 and Jupiter Swap API v2 are not enabled as graduated-pool fallback routes; they require separate venue, quote, instruction, simulation and accounting verification.

## Trust boundaries

- Wallet public addresses are user-controlled. The creator wallet is the payer and must explicitly approve creator launch transactions.
- WELP never asks for a seed phrase or private key.
- Provider responses and token metadata are untrusted inputs and must be validated.
- Unknown fields remain unknown. No fallback sample data is permitted.
- Metadata uploaded to public IPFS is publicly accessible.
- Reading a pool or preparing metadata does not authorize a transaction.

## Routes

The user-facing product routes are listed in the repository README. Legacy URLs redirect to the current launchpad routes.
