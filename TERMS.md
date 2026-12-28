# WELP UP — Terms of Use

**Effective date:** 26 December 2026  
**Service:** https://welpup.fun

These terms describe use of the WELP UP software interface. They should be reviewed by qualified counsel before being treated as final legal terms.

**Release note — 28 December 2026:** the reviewed source branch expands partner DBC trading-fee claims to verified, non-migrated WELP pools for the configured partner wallet. That source update is not a Production feature until merged and published through the protected release workflow. Users should check the live status endpoint before relying on a feature.

## 1. Service description

WELP UP is an early-stage, non-custodial Solana launchpad interface built around Meteora Dynamic Bonding Curve (DBC). Its Mainnet creator studio can prepare public token metadata, create or reuse a matching creator-owned immutable PoolConfig, and prepare an atomic DBC pool-creation plus first-buy transaction. Each on-chain step requires a fresh quote and simulation, explicit approval in the creator's connected Solana wallet, transaction confirmation and on-chain read-back.

The first Mainnet creator launch and atomic first-buy receipt was confirmed on 18 December 2026. Mainnet DBC buys and sells are enabled for verified, non-graduated WELP pools; original creators can claim eligible DBC trading fees from verified, non-migrated WELP pools. WELP pool-creation-fee claims are separately available to the configured platform fee-claimer across verified WELP pools, manually and only after explicit wallet approval; the WELP share is 0.009 SOL and Meteora receives 0.001 SOL. Partner DBC trading-fee claims are enabled for the configured WELP partner fee-claimer across verified, non-migrated WELP pools; the former one-pool pilot restriction is retired. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) for the full evidence boundary. Broader wallet/device and standalone buy/sell certification remain separate checks. WELP does not custody user assets or sign transactions on behalf of creators.

The Rewards page exposes a public read-only platform ledger and a wallet-scoped creator ledger. A displayed accrued amount is not the same as a completed claim: a claim must be signed by the authorised wallet and confirmed on Solana. WELP does not run automatic fee claims or background SOL transfers.

## 2. Wallets and network

Users connect a compatible third-party Solana wallet. WELP does not ask users to provide a seed phrase, private key or wallet export. Users are responsible for securing their wallet and independently verifying the selected network, token mint, pool address and any transaction displayed by wallet software.

Creator launch transactions are prepared and submitted only after the creator explicitly approves each request in a compatible wallet. WELP never requests or stores a seed phrase or private key, never performs background signing and does not receive delegated trading authority. Wallet compatibility varies by provider and device; broad compatibility has not been established.

## 3. Blockchain and third-party services

The interface relies on public Solana RPC, Meteora DBC/DAMM protocol accounts, Helius services, Pinata public IPFS storage, and read-only market context from Jupiter Price API v3, DEX Screener and GeckoTerminal. Aggregator prices, liquidity, volume and candles may refer to a different pool or venue; they are not WELP DBC reserves, price oracles, or executable trade quotes. These providers and protocols are independent of WELP and may return incomplete, delayed or unavailable data. Stryke is not queried or integrated in this release.

Blockchain transactions, once enabled and finalized, may be irreversible. WELP cannot reverse a transaction or recover assets sent to an incorrect address.

## 4. Creator metadata

Creator images and metadata uploaded through the creator studio are intended for public IPFS publication. Do not upload personal, confidential or unlawful content. A published IPFS record may remain accessible through public gateways even if it is removed from the WELP interface.

## 5. No financial, legal or tax advice

Pool information, prices, fee telemetry and token metadata are informational. They are not investment, trading, legal or tax advice and do not guarantee safety, liquidity, profit or successful execution. Digital assets are volatile and may lose all value.

## 6. Availability and changes

The service is provided on an early-stage basis and may be modified, interrupted or discontinued. Features may remain unavailable while technical, security or protocol release checks are incomplete. Source code, a passing build or a displayed status does not by itself prove a protocol account or transaction is valid.

## 7. Contact and updates

Any formal contact channel and the governing-law provisions must be confirmed by the service operator before production legal publication. Updated terms may be published at this path.
