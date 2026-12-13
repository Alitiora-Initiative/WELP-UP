# Meteora Dynamic Bonding Curve integration

## Current status

The Launch Studio's Meteora track is **read-only discovery**. It validates a configured DBC partner `PoolConfig` and lists matching standard `VirtualPool` and Token-2022 transfer-hook pool accounts directly from Solana RPC. It does not yet create pools, perform first buys, execute swaps, claim fees, migrate pools, or prove DAMM v2 LP locking.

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

The current WELP frontend uses `@solana/kit` / `@solana/react`, while Meteora's TypeScript DBC SDK 2.x uses `@solana/web3.js`. Do not casually mix wallet adapters or pass an unsigned transaction across incompatible wallet abstractions. The intended SDK surface is `createConfig2`, `createPool`, `swap2`, creator/partner claim instructions and `migrateToDammV2`; each flow needs an explicit bridge, client-side signing, simulation, devnet tests and transaction-result verification before a UI action is enabled.

A partner `PoolConfig` must be independently reviewed for the actual fee claimer, creator/partner split, base-fee scheduler, liquidity allocations, permanent lock percentages, migration fee and quote threshold. The integration must not assume a fixed 20% protocol deduction, fixed 50/50 split, or universal USD graduation threshold.

Meteora's mainnet migration keeper uses quote-token-specific eligibility. The documentation lists examples including 10 WSOL and 750 USDC; thresholds must be interpreted in the configured quote mint, not treated as a universal dollar equivalent.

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
