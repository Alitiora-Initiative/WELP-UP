# WELP UP Application Architecture

## Product boundary

WELP UP is a non-custodial interface for discovering and inspecting Meteora Dynamic Bonding Curve pools. It is not a generic Solana market scanner, AI analyst, autonomous trader, custody vault or swap desk. The current public application is read-only for on-chain transaction actions.

## Data flow

1. The browser loads the launchpad discovery or directory page.
2. The server validates the configured DBC PoolConfig and discovers matching VirtualPool accounts from the deployed Meteora DBC program.
3. Pool and mint state are decoded from RPC accounts. Display metadata is fetched for those actual mint addresses.
4. The token detail endpoint obtains recent signatures, parsed transactions, authorities, holders and fee state.
5. Trade direction and amount are derived from pool-vault balance changes. Only parsed chain activity is charted.
6. Portfolio reads the connected wallet's public address and matches its SOL/token accounts against the configured WELP DBC mint set.
7. The creator studio validates the input and uses Pinata to publish the image and metadata JSON.

## Services

- **Helius RPC:** server-side account, transaction and DAS reads. Use `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` only on the server.
- **Solana public RPC:** browser wallet client endpoint for the selected cluster; no Helius API key is exposed to the browser.
- **Meteora DBC:** deployed program and PoolConfig/VirtualPool state.
- **DAMM v2:** migration destination and position information, shown only when read and decoded.
- **DEX Screener:** keyless SOL/USD reference from a valid WSOL pair.
- **Pinata:** public IPFS image and metadata storage. `PINATA_JWT` stays server-side.

## Trust boundaries

- Wallet public address is user-controlled and read-only in the current portfolio flow.
- WELP never asks for a seed phrase or private key.
- Provider responses and token metadata are untrusted inputs and must be validated.
- Unknown fields remain unknown. No fallback sample data is permitted.
- Metadata uploaded to public IPFS is publicly accessible.
- Reading a pool or preparing metadata does not authorize a transaction.
- No custom WELP Anchor vault/launch program or server-side signer is used by this product.

## Routes

The user-facing product routes are listed in the repository README. Retired market, AI, vault and legacy swap routes are redirected to the current launchpad rather than kept as hidden product areas.
