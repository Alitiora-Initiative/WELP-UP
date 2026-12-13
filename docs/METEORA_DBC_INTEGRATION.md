# Meteora Dynamic Bonding Curve integration

## Current status

The Launch Studio includes live DBC pool discovery, Wallet Standard capability inspection, a browser-side SDK transaction builder, IPFS metadata pinning and pre-sign RPC simulation for DBC pool creation with an optional atomic first-buy. A generated base-mint keypair signs only in browser memory; the connected wallet receives the exact serialized transaction after simulation. The signing action remains disabled until the full Devnet lifecycle, partner configuration and DAMM v2 LP-lock behavior are independently verified.

The existing PumpPortal flow remains available as a collapsed legacy integration. It creates tokens on the public Pump.fun curve and is separate from Meteora DBC.

## Configuration

Set these as server-only deployment environment variables:

- `SOLANA_RPC_URL`: an RPC endpoint on the same network as the config.
- `METEORA_DBC_CONFIG_ADDRESS`: the public key of the partner `PoolConfig`.

Do not use a private key or secret signing material in either variable. If the config address is absent or invalid, discovery returns an explicit unavailable state. A valid config still does not enable transactions.

## Protocol constants and account layouts

- DBC program: `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN`
- Pool authority: `FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM`
- WSOL mint: `So11111111111111111111111111111111111111112`
- `PoolConfig` discriminator: `[26,108,14,123,116,230,129,43]`
- `PoolConfig` account size: 1,048 bytes including the 8-byte discriminator.
- `VirtualPool` discriminator: `[213,224,5,209,98,69,119,92]`
- `TransferHookPool` discriminator: `[237,219,184,23,42,189,169,35]`
- `VirtualPool` and `TransferHookPool` size: 424 bytes including the 8-byte discriminator.
- `PoolState.config` memcmp offset: byte 72 (8-byte discriminator + 64-byte volatility tracker).

The decoder checks program ownership, discriminator, fixed account size and config public key. It uses bigint for raw reserves and formats values only at the API boundary. The first discovery profile deliberately supports WSOL quote configs only so that reserve and threshold display uses the verified 9-decimal scale.

The partner config decoder reads fields from the published DBC v0.2.2 zero-copy layout. In particular, the migration option is DAMM v2 only when its encoded enum value is 1, and fixed token supply is indicated by the configured flag. The displayed creator trading-fee percentage is a raw config field, not a net fee quote.

## API

- `GET /api/meteora-dbc/status`: config verification and release blockers.
- `GET /api/meteora-dbc/pools`: up to 250 matching pool accounts grouped into active, near-graduation (80% or higher) and migrated sets.

The pool endpoint uses `getProgramAccounts` with `dataSize: 424` and a memcmp filter on the config at offset 72. It decodes actual account reserves and migration state; it does not invent token metadata, price, market capitalization, volume or candles.

## SDK and transaction roadmap

The current WELP frontend uses `@solana/kit` / `@solana/react` Wallet Standard hooks. Meteora's published TypeScript DBC SDK 2.x currently builds legacy `@solana/web3.js` transactions. Phase 2 adds `lib/meteora-wallet.ts`, which checks the connected wallet's `solana:signAndSendTransaction` feature, selected chain and legacy-transaction support, then passes the exact serialized bytes to the wallet and validates the returned 64-byte signature. This adapter is tested but is not called by the Launch Studio yet because no reviewed DBC transaction builder supplies the bytes.

The SDK surface is wrapped in `lib/meteora-dbc-transactions.ts`: `createPool`, `createPoolWithFirstBuy`, exact-input `swapQuote2`/`swap2`, creator and partner fee claims, and `migrateToDammV2`. The builder validates the partner config, uses bigint/BN for raw SOL and token values, partial-signs the mint or migration-position keypairs in the browser, attaches a fresh blockhash, and simulates before wallet approval. It then confirms the submitted signature and checks the resulting account state. The current UI wires the metadata upload and create-pool preparation path. DBC trading, fee-claim and manual-migration interfaces still require Devnet integration coverage. Never pass a private key to a server route or store generated signer material.

A partner `PoolConfig` must be independently reviewed for the actual fee claimer, creator/partner split, base-fee scheduler, liquidity allocations, permanent lock percentages, migration fee and quote threshold. The integration must not assume a fixed 20% protocol deduction, fixed 50/50 split, or universal USD graduation threshold.

Meteora's mainnet migration keeper uses quote-token-specific eligibility. The documentation lists examples including 10 WSOL and 750 USDC; thresholds must be interpreted in the configured quote mint, not treated as a universal dollar equivalent.

## Current implementation status

- **Implemented:** orange/gold/beige Launch Studio; on-chain config/pool discovery; SDK 2.0.1 transaction builders; exact SOL-to-lamports parsing; browser-only mint and migration-position signers; pre-sign simulation; IPFS metadata upload; create-pool/optional first-buy preparation; Wallet Standard serialization tests.
- **Still gated:** wallet submission in the UI, complete Devnet launch/buy/sell/fee-claim/keeper-or-manual-migration lifecycle, independent partner-config review and verification of DAMM v2 locked position accounts.
- **Not claimed:** a successful real Devnet launch, production launch readiness or proof of 100% locked DAMM v2 liquidity.lana Kit connection; a Wallet Standard `signAndSendTransaction` bridge for serialized legacy transactions; strict signature validation; nine wallet-bridge tests.
- **Not yet implemented:** Meteora SDK 2.x transaction composition, browser-only mint keypair lifecycle, metadata upload, create-pool/first-buy execution, exact-in swaps, creator/partner fee claims, DAMM v2 migration, and Devnet lifecycle simulations.
- **Never implied by wallet readiness:** a connected wallet supporting legacy signing does not mean a DBC transaction is built, safe, simulated or ready for Mainnet.

Run `npm run test:meteora-dbc` and `npm run test:meteora-wallet` for the account-decoder and wallet-bridge fixtures.

## Release gates

1. Configure and verify the intended partner `PoolConfig` on Devnet and Mainnet.
2. Verify all config fields and fee destinations against an approved launch policy.
3. Integrate DBC SDK 2.x transaction builders without weakening WELP's non-custodial wallet signing.
4. Simulate and test create, first buy, exact-in swap, sell, fee claims and DAMM v2 migration on Devnet.
5. Verify graduation and LP lock state from on-chain DAMM v2 accounts.
6. Complete independent program and frontend security review.
7. Enable user-facing transaction controls only after release approval.

Decoder fixture tests: `npm run test:meteora-dbc`. Passing local layout tests is not a protocol audit or Mainnet readiness certificate.

## References

- [Meteora DBC developer guide](https://docs.meteora.ag/developer-guides/dbc)
- [DBC TypeScript SDK](https://github.com/MeteoraAg/dynamic-bonding-curve-sdk)
- [DBC program source](https://github.com/MeteoraAg/dynamic-bonding-curve)
