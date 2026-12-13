# WELP UP — Meteora DBC launchpad technical whitepaper

**Version:** 2.0  
**Date:** 13 December 2026  
**Status:** Describes the current read-only chain terminal and metadata preparation flow, plus gated transaction design. Not an investment offer, audit report or promise of execution.

## 1. Abstract

WELP UP is a non-custodial Solana meme-token launchpad interface centered on Meteora Dynamic Bonding Curve discovery and DAMM v2 migration telemetry. Its current implementation reads on-chain pool state, reserves, prices, accrued fees, swap history, mint authorities, largest token accounts and the connected wallet's balances directly from Solana RPC. Creators can prepare a token identity and pin its image and Metaplex-style metadata JSON to IPFS.

A market display is not an order. Metadata on IPFS is not a minted token. A DBC migration flag is not proof of a permanent DAMM v2 LP lock. A source-level transaction builder is not an executed transaction.

## 2. Non-custodial principles

- WELP never asks for a seed phrase or user wallet private key.
- The connected Solana Wallet Standard provider remains the only authorized user-signing boundary.
- Server routes are read-only except for Pinata metadata uploads. They do not sign Solana transactions.
- No database is required for the initial read model: pool state and trade activity are fetched from Solana RPC.
- Missing provider data remains unavailable/unknown; no placeholder tokens, balances, trades or candles are used.

## 3. Current application

### 3.1 Discovery

The homepage queries the configured DBC PoolConfig and retrieves matching VirtualPool accounts. It presents new pools, pools beyond the 80% migration-progress display threshold, and accounts whose DBC migration flag is set. Reserve progress is computed against the PoolConfig quote-token migration threshold. The leader card identifies the most advanced active curve with an observed swap; it is not a price-momentum predictor.

### 3.2 Creator metadata

The create-coin studio validates a logo file, name, ticker, description and optional HTTPS social URLs. It pins the image and JSON metadata to IPFS with the existing Pinata credential. No token mint or pool is created by the metadata step.

### 3.3 Token war room

The token page fetches the matching DBC pool, decodes reserves, vault addresses, Q64.64 price, quote fee accumulators, migration status and pool type. It obtains recent signatures and parsed transactions, derives swap direction/amount from vault token-balance deltas, and creates one-minute OHLC candles from actual parsed swaps. No candles are synthesized when the pool has no trades.

The page also displays mint/freeze authority state and largest token accounts. It does not mark authority as revoked when the mint account could not be parsed.

### 3.4 Rewards and portfolio

The rewards page sums DBC creator, partner and protocol quote-fee fields read from PoolState. It does not claim those balances can be withdrawn until claim transactions are simulated and verified.

The portfolio reads a connected wallet's native SOL balance plus SPL Token and Token-2022 account balances for mints discovered under the configured PoolConfig. Current DBC price can be used for active curve holdings. Migrated token prices remain unavailable until a DAMM v2 price reader is validated. Sell controls remain disabled.

## 4. Target economics

The source-controlled profile records a one-billion-token, six-decimal SPL target; WSOL quote token; 35 SOL quote-reserve migration threshold; 0.01 SOL creation fee with the protocol-enforced 90/10 partner/Meteora distribution; exponential anti-sniper fee target from 20% to approximately 1.0068% over 120 one-slot periods (SDK-derived reduction factor 246; fee floors to 1.00% in basis points); quote-token fee collection; 50/50 split of the non-protocol fee share; 50/50 creator/partner permanent-locked LP allocation; and Q64.64 start/migration price targets for approximately 18/128.5243 SOL total-supply FDV.

These are proposed settings. The current PoolConfig decoder checks the supported fields, including the curve prices, token supply, fee scheduler, fee destinations, liquidity vesting and LP allocation; any additional/unrecognized protocol behavior still requires independent review. At period 120, the SDK's 246 reduction factor yields approximately 1.0068% before basis-point display rounding; the configured minimum is 1.00%. Actual net fee shares depend on the deployed PoolConfig and protocol deduction. All UI displays must use actual on-chain values once configured.

## 5. Transaction security boundary

Pool creation, first-buy, DBC swaps, creator/partner claims and DAMM v2 migration are not enabled. The inherited `bigint-buffer@1.1.5` advisory is addressed in this branch with a repository-local pure-JavaScript compatibility implementation; the latest Node CI job and both npm audit commands passed with zero reported vulnerabilities. That local fork is not an upstream patched release or an independent security audit, and the required Snyk status still reports one failed test. The Devnet E2E cannot start its proof-of-work claim because the ephemeral payer has 0 lamports; the upstream claim flow requires at least 5,000 lamports to pay the transaction fee, while both RPC/bootstrap funding attempts failed (HTTP 500/429). No Devnet or Mainnet WELP transaction has been submitted. WELP must keep transaction paths fail-closed until the Snyk/Rust/Devnet/deployment gates and an independent protocol review pass.

A reviewed integration must use a browser-only temporary mint signer, connected-wallet signing, exact transaction simulation, fresh blockhash, correct cluster/account checks and post-confirmation state reconciliation. No private key is stored in Vercel or server code.

## 6. Migration and permanent locks

The DBC account's migrated flag means the DBC curve has migrated. It does not prove a DAMM v2 position NFT, escrow or permanent lock. Before a lock badge is displayed, the DAMM v2 pool and position/escrow accounts must be fetched and their actual creator/partner allocations, ownership, lock period and withdrawal semantics decoded and independently checked.

## 7. Risk disclosure

Solana transactions can fail, be delayed, incur fees or be irreversible. Token prices and liquidity can change rapidly. A token audit, market metric, bonding-curve reserve or fee configuration is not a guarantee of safety, profit, exit liquidity, listing or permanent locking.
