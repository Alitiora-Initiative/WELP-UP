# Meteora Dynamic Bonding Curve integration

**Production status on main:** read-only partner configuration verification and pool discovery. No production Meteora transaction submission is enabled.

## Implemented on main

- Decode a configured Meteora DBC PoolConfig only when the account owner, discriminator, size and expected published layout match.
- Fail closed when the config address is absent/invalid, the RPC is unavailable or the config does not match the supported read profile.
- Discover real matching standard VirtualPool and Token-2022 transfer-hook pool accounts from Solana RPC.
- Decode reserves and migration state using integer-safe raw amounts and report actual values only.
- Present DBC status and pools in the Launch Studio.
- Retain PumpPortal/Pump.fun as a separate, collapsed legacy launch integration.

## Not enabled on main

- Meteora pool creation or browser mint signer submission.
- Atomic first-buy, DBC swap or sell.
- Creator or partner fee claims.
- DAMM v2 migration and position/LP locking.

A separate engineering branch contains SDK transaction-builder and IPFS-metadata experiments. That branch is not the production release. It must not be advertised as an active launchpad or merged while the dependency security gate and Devnet lifecycle evidence are incomplete.

## Network configuration

Use matching values for browser wallet chain, browser RPC, server RPC and the PoolConfig address:

- NEXT_PUBLIC_SOLANA_CLUSTER: mainnet-beta or devnet.
- NEXT_PUBLIC_SOLANA_RPC_URL: browser RPC for the same cluster.
- SOLANA_RPC_URL: server-side RPC for the same cluster.
- METEORA_DBC_CONFIG_ADDRESS: public PoolConfig address on that same cluster.

Never place wallet secret material in environment variables. Provider credentials remain server-only.

## Supported discovery profile

The discovery profile is intentionally constrained to the verified WSOL quote mint, DAMM v2 migration enum and fixed-token-supply flag. A valid config is not automatic approval: independently review token program, decimals, base-fee scheduler, partner/creator claims, migration threshold, pool allocation and DAMM v2 lock behavior before building any transaction.

## API

- GET /api/meteora-dbc/status: PoolConfig verification and blockers.
- GET /api/meteora-dbc/pools: matching pools from Solana RPC, grouped by active/near-graduation/migrated state.

These endpoints are read paths. They do not mint a token, quote a swap, submit a transaction or create liquidity.

## Release gate

Follow RELEASE_GATES.md. Production enablement requires a secure/pinned dependency graph, independent PoolConfig review, browser-only signers, simulation, full Devnet lifecycle, confirmed account state and independent security sign-off.
