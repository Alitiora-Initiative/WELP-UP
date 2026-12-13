# WELP UP Stage 1 roadmap

**Updated:** 13 December 2026  
**Product:** Non-custodial Solana launchpad on Meteora DBC + DAMM v2.

This roadmap separates implemented software paths from verified chain activity. A builder, passing simulation or blank config value is not a confirmed launch or trade.

## Stage 1 implementation

- [x] Meteora DBC program integration using the deployed program `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN`.
- [x] Cluster-specific public config constants; Devnet active, Devnet/Mainnet PoolConfig fields blank pending on-chain verification.
- [x] Public partner fee-claimer address in source configuration.
- [x] PoolConfig owner/layout/profile validation and live VirtualPool discovery.
- [x] Q64.64 spot-price and supply-based FDV calculation, quote-reserve graduation progress, on-chain fee telemetry and swap-derived candles.
- [x] Metadata preparation and IPFS upload using existing Pinata credentials.
- [x] Wallet Standard and Trust Wallet signing helpers, with exact-message simulation before wallet approval.
- [x] Meteora DBC create-pool-with-first-buy, curve quote/swap, creator/partner claim and DAMM v2 migration builders.
- [x] DAMM v2 post-graduation exact-in swap builder.
- [x] Mainnet partner-only PoolConfig card with live rent/fee estimate and account verification.
- [x] DAMM v2 Position and position-NFT custody decoding; lock display remains unverified unless every required check passes.
- [x] About, FAQ, Docs, Whitepaper, Safety, Terms and Privacy surfaces rewritten for Stage 1.

## Remaining live certification

1. Obtain Devnet SOL for the memory-only ephemeral payer using the available official faucet/PoW path. Preserve the actual HTTP/RPC response if the faucet rate-limits.
2. Create and verify the permanent WELP Devnet PoolConfig with the public partner fee-claimer address, then persist only the returned verified public account address into `DEVNET_DBC_CONFIG`.
3. Launch a real Devnet test token with `createPoolWithFirstBuy`.
4. Execute subsequent DBC buy and sell swaps.
5. Verify `GET /api/pools`, `GET /api/pools/[mint]`, successful trade history, price, FDV and quote-reserve progress.
6. Generate 1m/5m/15m/1h candles from those actual swaps.
7. Use a separate ephemeral test config with the ephemeral wallet as creator and fee claimer to execute both claim instructions; verify native SOL balance increases net of transaction fee.
8. Check the 35 SOL quote-reserve migration threshold. Execute migration only if the live account meets it, then re-read DBC and DAMM v2 state.
9. Run lint, TypeScript, all tests, production build, responsive tests, dependency audits and the CI/Rust checks.

The permanent WELP config must retain the public partner fee-claimer address. The isolated test config exists only to test creator and partner claim instructions with a signer available to the E2E runner.

## Mainnet activation

The founder initializes the reusable Mainnet PoolConfig from `/rewards` using the connected partner wallet. The card is only visible while `MAINNET_DBC_CONFIG` is empty and the wallet equals `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`. It builds/simulates Meteora `createConfig2`, reads exact rent and fee estimates, prompts Trust Wallet/Wallet Standard, and verifies the resulting account. Planning reserve is about 0.008185 SOL rent + 0.005 SOL gas buffer (about 0.013185 SOL; approximately US$0.86 with headroom). The founder then writes the verified public config address to source; Devnet remains the default.

## Explicit Stage 1 non-goals

- Deploying a custom WELP Rust bonding-curve program.
- A server-side private key, custodial hot wallet or unattended signing.
- Fake tokens, synthetic trades/candles, guessed config addresses or invented transaction signatures.
- Additional environment secrets or a new application database.
- Promises of price, liquidity, listing, returns or risk-free trading.