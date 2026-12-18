# WELP UP Application Architecture

## Product boundary

WELP UP is a non-custodial Solana launchpad interface for discovering Meteora Dynamic Bonding Curve (DBC) pools and preparing creator-owned Mainnet launches. The creator flow can create or reuse an exact immutable PoolConfig and submit one atomic DBC pool-creation plus first-buy transaction after live quotes, simulation and explicit wallet approval. A Trust Wallet Mainnet creator launch and atomic first buy were confirmed on 18 December 2026. Mainnet DBC follow-up buys/sells are enabled only for verified, non-graduated WELP pools through quote, simulation and wallet approval. Mainnet fee claims, DAMM v2 migration and graduated-pool swaps remain disabled pending separate transaction and position verification.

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

The future venue selection is state-dependent:
- An active, non-migrated VirtualPool uses the Meteora DBC SDK quote and swap path.
- A migrated pool uses a separately verified Meteora DAMM v2 quote and swap path.
- Jupiter Swap API v2 may be considered as a routing fallback only when it returns an executable route for the exact WELP mint and the selected pool/mint is still in the WELP allowlist.

The Mainnet trade page currently renders only the interface. It does not quote, sign, send, or claim that a trade is available. The existing `executeWelpSwap` helper is explicitly Devnet-gated and is not a Mainnet authorization. Each venue needs independent transaction review, simulation, wallet compatibility testing, slippage and fee presentation, post-confirmation state reconciliation and rollback-safe error handling.

## Trust boundaries

- Wallet public addresses are user-controlled. The creator wallet is the payer and must explicitly approve creator launch transactions.
- WELP never asks for a seed phrase or private key.
- Provider responses and token metadata are untrusted inputs and must be validated.
- Unknown fields remain unknown. No fallback sample data is permitted.
- Metadata uploaded to public IPFS is publicly accessible.
- Reading a pool or preparing metadata does not authorize a transaction.

## Routes

The user-facing product routes are listed in the repository README. Legacy URLs redirect to the current launchpad routes.
