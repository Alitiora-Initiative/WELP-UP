# Mainnet creator discovery and DBC buy release gate

## Automatic discovery

The Mainnet /api/pools endpoint does not depend on a hard-coded list of creator mints. discoverWelpLaunchpadConfigs() starts with the two immutable WELP partner configs, then uses Helius getProgramAccountsV2 cursor pagination to find additional Meteora DBC PoolConfigs whose fee claimer matches the published WELP partner address and whose quote mint is WSOL.

Each discovered account is decoded and checked against the WELP SDK-generated Blitz/Titan profile, including supply, decimals, fee schedule, curve prices, migration threshold, pool fee and LP allocation. The pool directory then scans every verified config with its own cursor pagination, decodes the associated VirtualPool accounts and returns sourced token/mint metadata, price, reserves, progress, and trade history.

The public production smoke test previously verified both partner configs and a complete, error-free Helius pool scan. It returned zero creator pools because no new creator-owned Mainnet coin had yet been launched. Therefore, the discovery mechanism is implemented, but a new coin still needs to be launched on Mainnet and observed in the live directory before discovery is considered end-to-end verified.

## Quote-first Mainnet DBC buy

The /trade route now prepares a buy only for a coin already present in the verified Mainnet pool directory. The browser transaction builder independently rechecks:

- The wallet is on the active Mainnet cluster.
- The DBC pool belongs to the supplied PoolConfig and mint.
- The pool has not migrated.
- The config uses the published partner fee-claimer, WSOL quote mint, standard SPL token and expected pool-creation fee.
- The mint decimals match the verified directory and the mint/freeze authorities are revoked.

The builder obtains a Meteora ExactIn quote with a 1% slippage bound, builds swap2, prepares a simulation-backed transaction-cost quote and returns the minimum token output plus network fee and rent details. It uses the public Solana Mainnet RPC for the DBC trade path; it does not reuse the creator-launch proxy, which intentionally restricts broadcasts to creator-launch instructions. This preparation phase does not ask for a wallet signature.

## Execution and remaining proof

MAINNET_DBC_BUYS_ENABLED remains **false**. The confirm button is intentionally disabled. Opening the gate requires a newly launched Mainnet coin and a real-device wallet test that covers quote freshness, wallet approval, transaction confirmation, exact-message integrity and the user's token-balance read-back. The user must approve and fund any real transaction; the application does not custody wallet keys.

Only the active DBC buy route is prepared. DBC sells are not released. Graduated coins are explicitly rejected by this route; DAMM v2 buy/sell execution requires a separate implementation and verification. This also does not guarantee that Phantom's external swap interface or every third-party wallet/aggregator automatically lists every WELP token. WELP's own directory and trade route are the first supported path; external routing and indexing need separate tests.
