# Meteora Dynamic Bonding Curve integration

## Current status

The Launch Studio now includes **read-only discovery, a local launch-draft/review workflow, and a Wallet Standard legacy-transaction signing bridge**. It validates a configured DBC partner `PoolConfig` and lists matching standard `VirtualPool` and Token-2022 transfer-hook pool accounts directly from Solana RPC. The launch form validates name, ticker, metadata URI and a first-buy planning amount locally; it does not upload metadata or create a transaction. No DBC pool creation, first buy, swap, fee claim or migration transaction is currently enabled, and no DAMM v2 LP lock is certified.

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

The current SDK surface includes `createConfig2`, `createPool`, `swap2`, creator/partner claim instructions and `migrateToDammV2`. A reviewed adapter still needs to compose those instructions, handle the base-mint partial signer entirely in-browser, verify wallet chain/network alignment, simulate the exact user-visible message, and confirm the final transaction status. Do not send an arbitrary server-built transaction or store the mint secret on the server. No transaction action may be enabled until the builder and Devnet lifecycle tests pass.

A partner `PoolConfig` must be independently reviewed for the actual fee claimer, creator/partner split, base-fee scheduler, liquidity allocations, permanent lock percentages, migration fee and quote threshold. The integration must not assume a fixed 20% protocol deduction, fixed 50/50 split, or universal USD graduation threshold.

Meteora's mainnet migration keeper uses quote-token-specific eligibility. The documentation lists examples including 10 WSOL and 750 USDC; thresholds must be interpreted in the configured quote mint, not treated as a universal dollar equivalent.

## Phase 2 implementation status

- **Implemented:** orange/gold/beige Launch Studio redesign; creator draft validation and review panel; wallet capability inspection from the existing Solana Kit connection; a Wallet Standard `signAndSendTransaction` bridge for serialized legacy transactions; strict signature validation; nine wallet-bridge tests.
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
