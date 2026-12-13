# Stage 1 architecture

## Protocols and trust boundaries

WELP UP is a non-custodial web client for the already-deployed Meteora programs:

- Meteora Dynamic Bonding Curve (DBC): `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN`.
- Meteora DAMM v2: official DAMM v2 SDK and deployed program.
- Solana SPL Token / Associated Token programs for standard SPL token accounts.

Stage 1 does not deploy a custom Rust program. A DBC pool is created from a verified DBC PoolConfig; a pool that reaches its quote-reserve graduation threshold can migrate to DAMM v2 through Meteora's migration builder.

## Configuration

`src/config/launchpad.ts` is the public source of truth:

- `ACTIVE_CLUSTER` is fixed to `devnet` for Stage 1.
- `PARTNER_FEE_CLAIMER` is the public address `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` stay empty until an account is created and verified on its corresponding cluster.
- The Devnet and Mainnet config values must never be interchanged.

Server code uses `HELIUS_API_KEY` and `HELIUS_RPC_URL` only when already configured. Browser transaction builders use public cluster RPC URLs so no server credential is exposed to the browser. Pinata metadata uploads use the existing `PINATA_JWT` on the server; the browser receives only a short-lived signed upload URL.

## Client transaction lifecycle

1. Validate user inputs and read the active-cluster PoolConfig/VirtualPool state.
2. Build the transaction with the Meteora DBC or DAMM v2 SDK.
3. Attach a fresh blockhash and fee payer.
4. Partially sign only local ephemeral mint/position signers where required.
5. Simulate the exact transaction on the same cluster before opening a wallet prompt.
6. Ask the connected Wallet Standard account or Trust Wallet provider to sign and submit.
7. Confirm the signature and re-read protocol state before displaying success.

There is no backend wallet, no custody of user funds and no `PARTNER_PRIVATE_KEY`. Generated mint, config and migration position signer keypairs are memory-only and their secret arrays are cleared after use.

## Trading route

- Before graduation, the pool is quoted with DBC `swapQuote2` and the transaction uses `swap2`.
- After graduation, the DBC migrated state is checked, the official DAMM v2 pool address is derived from the DBC PoolConfig, and the DAMM v2 pool is checked for the expected base/quote mints before quoting and building a DAMM v2 swap.
- A DBC swap is rejected after migration. Failed reads or mismatched token mints fail closed.

## Fee claims

Creator fee claims require the pool's creator public key. Partner fee claims require the PoolConfig's configured `feeClaimer`. WELP reads actual on-chain fee metrics, builds the corresponding Meteora instruction, simulates it, asks the correct wallet to sign, confirms it and refreshes the account state. Claiming is never authorized by a UI label alone.

The Devnet E2E script uses a separate temporary config to assign the ephemeral test wallet both creator and fee-claimer authority. This tests both claim instructions without replacing the public WELP partner address.

## Graduation and LP-lock verification

DBC migration and DAMM v2 permanent lock are separate assertions. `lib/server/damm-v2-lock.ts`:

- reloads the migrated DBC pool and config;
- derives the official DAMM v2 pool address and verifies the configured token pair;
- decodes DAMM v2 Position accounts for that pool;
- checks positive permanent-locked liquidity and zero unlocked/vested liquidity;
- derives each position's canonical position-NFT custody PDA and checks that it holds exactly one matching NFT.

Only complete evidence for all discovered positions can be reported as verified locked. Missing/ambiguous accounts or partial state remain **unverified**.

## API data model

- `GET /api/pools`: live DBC pool discovery, config validation, reserves, price, supply, FDV and graduation progress.
- `GET /api/pools/[mint]`: pool-specific price/FDV/progress, decoded security details, recent successful trade history and fee data.
- `GET /api/pools/[mint]/candles`: OHLCV candles derived from parsed successful transactions and actual vault token-balance deltas.

No static mock market, fabricated trade, synthetic candle or optimistic LP lock is substituted when source data is missing.

## Responsive surfaces

The target viewport classes are 375×667 (iPhone 8), 1024–1366px laptops, and 1440px+ desktop. Responsive checks include Rewards, launch studio and the connected-wallet surfaces. Device emulation is not a replacement for testing an actual Trust Wallet iOS DApp browser.