# WELP UP — Stage 1 Technical Whitepaper

**Meteora Dynamic Bonding Curve + DAMM v2 · Version 3.0 · 13 December 2026**

WELP UP is a non-custodial Solana token launchpad and trading terminal. Stage 1 integrates Meteora's already-deployed Dynamic Bonding Curve (DBC) program, \`dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN\`, and Meteora DAMM v2. Stage 1 does not deploy a custom WELP Rust program.

## 1. Architecture

WELP reads Solana DBC PoolConfig and VirtualPool accounts through RPC. It validates the configured launch profile and derives pool reserves, Q64.64 spot price, mint supply, FDV, fee accumulators, migration progress and parsed trade history. Candles are calculated only from successful parsed swaps and actual pool vault token-balance deltas.

Creators can prepare an image and token metadata JSON, which are pinned using the existing Pinata integration. Metadata pinning is separate from token mint creation and DBC pool creation.

## 2. Network configuration

Stage 1 defaults to Devnet. \`ACTIVE_CLUSTER\` is hard-set to \`devnet\`. \`DEVNET_DBC_CONFIG\` remains blank until a real Devnet PoolConfig has been created and verified; \`MAINNET_DBC_CONFIG\` remains blank until the founder initializes Mainnet through the Rewards admin card and commits the verified public address.

The public partner fee-claimer address is \`Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr\`. This address is public configuration, not a signing secret. No \`PARTNER_PRIVATE_KEY\`, private key file, server signer or new environment secret is required.

## 3. Stage 1 economic targets

| Parameter | Target |
|---|---|
| Quote asset | Native SOL / WSOL |
| Token standard | SPL |
| Supply / decimals | 1,000,000,000 / 6 |
| DBC quote-reserve graduation trigger | **35 SOL** |
| Pool creation fee | **0.01 SOL** |
| Partner / Meteora creation-fee share | **0.009 / 0.001 SOL** |
| Opening / final exponential fee | 20% / approximately 0.9945% |
| Exponential reduction factor / periods | 247 / 120 one-slot periods |
| Trading fee collection | QuoteToken |
| Creator / partner trading-fee allocation | 50% / 50% of the applicable creator/partner share |
| Intended DAMM v2 permanent-lock allocation | 50% creator / 50% partner |

The 35 SOL value is a quote-reserve migration threshold. It is not a guaranteed market capitalization, fundraising target or required creator deposit. The 0.01 SOL pool-creation fee is separate from reusable PoolConfig account rent. Meteora's DBC fee rule allocates 90% to the partner and 10% to the protocol. The factor-247 schedule is approximately 0.9945% after 120 one-slot periods; protocol account values are authoritative over source-level targets.

## 4. Wallet transaction flow

A supported transaction is assembled by the relevant Meteora SDK, assigned a fresh blockhash and fee payer, partially signed only by any necessary memory-only ephemeral mint/position account, simulated against the selected cluster, and then presented to the connected Wallet Standard or Trust Wallet provider for user signing. WELP confirms the transaction and re-reads the resulting account before reporting success.

The server does not sign Solana writes. WELP does not request or store recovery phrases, seed phrases or user private keys. Ephemeral secret-key byte arrays are kept in memory and cleared after use.

## 5. Trading, claims and graduation

Before graduation, DBC trades use Meteora \`swapQuote2\` and \`swap2\`. After the DBC account confirms migration, WELP derives and verifies the corresponding DAMM v2 pool and uses the DAMM v2 SDK for quotes and exact-in swaps. The DBC swap path refuses already-migrated pools.

Creator claims require the pool creator authority. Partner claims require the PoolConfig's configured fee claimer. Both are built using the Meteora SDK, simulated before signing, and confirmed on-chain before success is displayed.

Migration readiness is computed from the live quote reserve and configured threshold. The migration transaction is submitted only if on-chain conditions meet that threshold.

## 6. DAMM v2 LP-lock verification

A DBC migrated flag is not proof of a permanent LP lock. WELP must independently decode DAMM v2 Position accounts for the derived pool, check positive permanent-locked liquidity and zero unlocked/vested liquidity, and verify the canonical position-NFT custody account. If any account or field cannot be confirmed, LP status remains **unverified**.

## 7. Mainnet config activation

The \`/rewards\` admin card is visible only when \`MAINNET_DBC_CONFIG\` is empty and the connected wallet exactly matches the configured partner address. The founder opens WELP in Trust Wallet's iPhone DApp browser, opens Rewards and taps **Create Mainnet DBC Config**. The browser builds \`createConfig2\`, fetches live rent and transaction-fee estimates, simulates the exact transaction and prompts Trust Wallet to sign. After confirmation, WELP re-reads and verifies the config account; the founder copies its public address into \`MAINNET_DBC_CONFIG\` and deploys the source update.

The planning reserve is approximately **0.008185 SOL account rent + 0.005 SOL gas buffer = 0.013185 SOL**, with an approximate **US$0.86 budget including headroom**. The actual rent and transaction fee vary and are shown before approval. Pool creation fees are separate.

## 8. Live Devnet certification

Certification requires actual chain receipts for ephemeral payer funding, PoolConfig creation, token launch with atomic first buy, subsequent buy and sell, live pool-list and pool-detail APIs, trade-derived candles, creator and partner claims, and migration readiness. If the external faucet prevents funding, the exact error must be recorded and the lifecycle remains incomplete. No synthetic config address, mint, pool or signature is published.

## 9. Risk

Solana transactions may fail, incur network fees or become irreversible after confirmation. Tokens can be malicious, illiquid, frozen or impossible to sell. Quotes, prices, decoded lock data and RPC responses may be incomplete or stale. WELP does not guarantee execution, liquidity, listing, token value or profit. This whitepaper is technical information, not investment advice or an independent audit.