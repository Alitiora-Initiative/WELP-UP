# WELP UP Application Architecture

## Product boundary

WELP UP is a non-custodial interface for discovering and inspecting Meteora Dynamic Bonding Curve pools. The current public application is read-only for on-chain transaction actions.

## Data flow

1. The browser loads the launchpad discovery or directory page.
2. The server validates the configured DBC PoolConfig and discovers matching VirtualPool accounts from the deployed Meteora DBC program.
3. Pool and mint state are decoded from RPC accounts. Display metadata is fetched for those actual mint addresses.
4. The token detail endpoint obtains recent signatures, parsed transactions, authorities, holders and fee state.
5. Trade direction and amount are derived from pool-vault balance changes. Only parsed chain activity is charted.
6. Portfolio reads the connected wallet's public address and matches its SOL/token accounts against the configured WELP DBC mint set.
7. The creator studio validates the input and uses Pinata to publish the image and metadata JSON.

## Services

- **Helius RPC:** server-side account, transaction and DAS reads, plus the same-origin creator-launch preparation relay. The `/api/creator-launch/rpc` route is limited to bounded reads and exact WELP creator PoolConfig / pool-plus-first-buy simulation; it rejects all transaction-broadcast methods. Use `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` only on the server.
- **Solana public RPC:** remains the broadcast endpoint for `signTransaction` wallets. Wallets that support `signAndSendTransaction` submit through their own provider. Confirmation and read-back for the creator launch path use the server Helius connection; no Helius API key is exposed to the browser.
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

- Wallet public address is user-controlled and read-only in the current portfolio flow.
- WELP never asks for a seed phrase or private key.
- Provider responses and token metadata are untrusted inputs and must be validated.
- Unknown fields remain unknown. No fallback sample data is permitted.
- Metadata uploaded to public IPFS is publicly accessible.
- Reading a pool or preparing metadata does not authorize a transaction.

## Routes

The user-facing product routes are listed in the repository README. Legacy URLs redirect to the current launchpad routes.
