# WELP UP — Current Capabilities and Limits

This document describes the current Meteora DBC launchpad release. It is not a promise that a future transaction feature is available.

## Available now

- Discover configured Meteora DBC pools from Solana RPC.
- Search and filter the discovered pool set.
- Inspect pool reserves, on-chain spot price, quote-reserve progress and migration state.
- Inspect parsed swap history, mint/freeze authority state and largest token accounts where returned by RPC.
- Prepare creator metadata and upload public image/JSON files to IPFS through Pinata.
- Create a per-selection Blitz or Titan PoolConfig and DBC pool on Devnet with separate explicit wallet approvals; Creator Studio does not make an automatic first buy.
- Submit Devnet DBC buy/sell transactions and eligible creator/partner fee claims through explicit connected-wallet approvals.
- View the passed Blitz and Titan operator-run test records, clearly labelled `DEVNET · TEST ONLY`.
- Read creator, partner and protocol fee accumulators from DBC PoolState.
- Read connected-wallet SOL and configured DBC token holdings.
- Inspect the health/configuration checks on the system-status page.

## Not enabled

- Mainnet token/pool launches, swaps or fee claims. Mainnet remains disabled and is not activated by the Devnet test records.
- Atomic create-and-buy in the public Creator Studio; PoolConfig creation and DBC pool creation are separate wallet-approved steps.
- DAMM v2 migration submission from the current workflow.
- A claim that migrated liquidity is permanently locked without independently decoded position/escrow proof.

## Data and safety limits

- A pool is displayed only when its on-chain account owner, discriminator, layout and configured PoolConfig association pass validation.
- The pool feed is bounded. A truncated list must be identified as partial; absence from the list is not proof that an asset does not exist.
- Token display metadata is provider data and may be absent or stale. For the exact passed Blitz/Titan Devnet test pools, names and symbols may fall back to the matching certification record; all other unknown labels remain unavailable. On-chain mint and pool accounts remain authoritative for chain state.
- SOL/USD is a reference value from a public WSOL pair. If no acceptable pair is returned, USD values stay unavailable.
- Total-supply valuation is FDV, not circulating market capitalization.
- Parsed trade history is limited by available signatures and parsed transaction responses. No synthetic candles or fills are generated.
- Largest token accounts are not necessarily unique beneficial owners.
- Mint/freeze authority status remains unknown when the mint account cannot be read or decoded.
- DBC migration state alone does not verify DAMM v2 position ownership or a permanent LP lock.
- Pinata metadata publication creates public IPFS content. Do not include private information in names, descriptions, images or social links.

## Wallet and operator boundaries

WELP does not request or store user seed phrases or private keys. Helius and Pinata credentials are server-side. A connected wallet is not a delegated signer for background actions. Operator scripts must not silently submit a transaction or treat a read-only scan as claim approval.

Digital assets are risky. Verify the network, token mint, pool account and transaction details independently.
