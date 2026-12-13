# Meteora DBC and DAMM v2 integration

## Program and SDK

Stage 1 uses Meteora's deployed Dynamic Bonding Curve program:

`dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN`

Graduation target is Meteora DAMM v2. The project uses the official DBC SDK for `createConfig2`, `createPoolWithFirstBuy`, `swapQuote2`, `swap2`, creator/partner fee claims and `migrateToDammV2`; the DAMM v2 SDK builds post-graduation swaps and decodes positions. No WELP Rust program is deployed for Stage 1.

## Canonical config

Source: `lib/launchpad/meteora-config.ts`. Public cluster configuration: `src/config/launchpad.ts`.

| Setting | Stage 1 target |
|---|---|
| Quote asset | Native SOL / WSOL |
| Token type | SPL |
| Supply | 1,000,000,000 |
| Decimals | 6 |
| Initial virtual market-cap target | 18 SOL |
| Quote-reserve migration threshold | 35 SOL |
| Migration option | DAMM v2 |
| Pool creation fee | 0.01 SOL |
| Partner / Meteora creation-fee split | 0.009 / 0.001 SOL |
| Base fee schedule | Exponential |
| Start / end | 20% / approximately 1% |
| Reduction factor | 247 |
| Period count / cadence | 120 / 1 slot |
| Fee collection | QuoteToken |
| Creator / partner trading-fee split | 50% / 50% of creator/partner share |
| Intended permanent LP allocation | Creator 50% / partner 50% |

Meteora's DBC fee rules allocate 90% of the configured pool-creation fee to the partner and 10% to the protocol. The deployed program's fee calculation and decoded PoolConfig remain authoritative. The 35 SOL value is the quote-reserve graduation threshold; it must not be described as a guaranteed market cap or a creator deposit.

## Current public configuration

- `ACTIVE_CLUSTER`: `devnet`.
- `PARTNER_FEE_CLAIMER`: `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`.
- `DEVNET_DBC_CONFIG`: blank until the actual Devnet config-creation transaction is confirmed and the account passes verification.
- `MAINNET_DBC_CONFIG`: blank until the founder initializes the Mainnet config through the Rewards admin card, verifies the account and adds the public address to source.

Do not substitute a guessed address, use the Mainnet config on Devnet, or present an empty config as operational.

## Wallet signing and transaction preparation

Pool creation, first buy, curve swaps, claims and migration are client-side SDK-built transactions. The app:
1. validates the selected pool/config, authority and user input;
2. builds the SDK transaction with a fresh blockhash;
3. partially signs only a locally generated ephemeral mint/position account where needed;
4. simulates the exact message on the selected cluster;
5. requests a signature from the connected Wallet Standard or Trust Wallet account;
6. confirms and verifies the resulting on-chain state.

No server-side signer or `PARTNER_PRIVATE_KEY` is used. Secret keys for ephemeral mint/position signers are held only in memory and cleared after use.

### Mainnet config admin card

The /rewards card is visible only when `MAINNET_DBC_CONFIG` is empty and the connected wallet matches `PARTNER_FEE_CLAIMER`. It uses `createConfig2`, calculates actual account rent and transaction fee from Mainnet RPC, simulates the transaction, then requests wallet approval. The resulting account is re-read and checked before its address is shown.

Planning reserve: approximately 0.008185 SOL config-account rent + 0.005 SOL gas buffer = 0.013185 SOL before fee variance. A roughly US$0.86 budget includes headroom and changes with SOL price. The card shows the exact RPC-derived rent and network-fee estimate before approval. Creating a reusable PoolConfig does not itself charge the separate 0.01 SOL pool-creation fee.

On iPhone 8, open welpup.fun in Trust Wallet's DApp browser, select the configured partner account, open Rewards, and use the visible **Admin: Initialize Mainnet DBC Config** card. Confirm the account, network and Meteora config transaction in the Trust Wallet prompt before signing. Never share the seed phrase or private key with WELP.

## DBC trading

Before graduation, `buildMeteoraSwapTransaction` obtains the Meteora `swapQuote2` quote and creates `swap2`; the exact transaction is simulated before a wallet prompt. The client refuses a DBC swap if `isMigrated` indicates graduation.

## DAMM v2 trading and positions

After graduation, the DAMM v2 swap builder:
- re-reads the DBC migrated pool/config;
- derives the DAMM v2 pool using Meteora's published migration mapping;
- verifies that the DAMM v2 pool contains the expected base and quote mints;
- obtains a quote and builds the exact-in SDK swap;
- simulates it before wallet signing.

The API does not infer permanent lock from the DBC migration flag. It decodes DAMM v2 Position accounts, checks the permanent/unlocked/vested liquidity values, and verifies canonical position-NFT custody. If any requirement is missing, the status is **unverified**.

## Devnet lifecycle

Run `npm run launchpad:devnet-e2e` to create an ephemeral in-memory payer and attempt funding through the supported faucet/RPC paths. The script tries bounded retries, then documented proof-of-work faucets, retaining the actual faucet/RPC error when funding cannot be obtained.

On a funded run, the script creates/validates the permanent WELP Devnet PoolConfig with the public partner address, launches a test mint with atomic first buy, executes subsequent buy and sell swaps, creates a second isolated config for creator/partner claim tests, verifies native SOL claim proceeds net of transaction fees, checks migration readiness and migrates only if the real threshold is met. The ephemeral signer and generated mint/config/position secrets are cleared on exit.

The script writes the verified permanent address to `DEVNET_DBC_CONFIG` only after creation and on-chain re-read. Until that successful run occurs, there is no address or signature to publish.