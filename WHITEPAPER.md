# WELP UP — Technical Whitepaper

**Version:** 1.2  
**Date:** 13 December 2026  
**Status:** Current product and gated protocol design. Not an investment offer, security audit or promise of execution.

## 1. Abstract

WELP UP is a browser-based Solana market research and wallet-signed trading console. It combines market discovery, deterministic screening, token research, public wallet information, Jupiter swap review, a read-only AI market analyst and a staged Meteora Dynamic Bonding Curve Launch Studio.

The product is organized around verifiable data and user-controlled signing. A market signal is not an order. A transaction preview is not a chain confirmation. A program source file is not a deployed program.

## 2. Design principles

- No wallet seed phrase or private key is requested or stored by WELP.
- Supported transfers are reviewed and signed by the connected wallet.
- Missing market/security/provider data remains unavailable or unknown.
- Market scores are filters, not predictions or probabilities of profit.
- Transaction amounts use exact raw integer units.
- Protocol/fee state is shown honestly; a proposal is not described as collected revenue.
- Production feature claims refer to the main branch and verified deployments only.

## 3. Current application

### 3.1 Market discovery and signals

Market surfaces retrieve provider data and apply the versioned `welp-market-quality-v2` weighted heuristic on a 0–100 scale. Eligibility requires a score of at least 80 and no hard blockers. Watch identifies below-floor candidates without hard blockers; Blocked identifies hard risk failures. Missing trade-count data earns no artificial positive buy-pressure points. The score is a research filter, not a probability of profit and cannot prove that a token is safe or liquid.

### 3.2 Manual swaps

The swap service requests an order from Jupiter Swap API v2 after validating the raw amount, token screening state and server-owned fee configuration. The browser hands the transaction to the connected wallet. WELP does not sign or trade unattended.

The manual buy amount has no WELP per-buy maximum. The amount must still be positive, fit the Solana u64 instruction representation, be covered by the wallet with a 0.003 SOL network-fee reserve, and be supported by a fresh quote/route. The current dashboard requests 50 bps slippage and blocks price impact above 2.5%. Provider and network constraints remain.

### 3.3 AI analyst

The analyst is a one-request read-only explanation over a bounded public market snapshot. It has no wallet, signer, tool-calling or transaction capability. Output is untrusted commentary and cannot override deterministic eligibility or security checks.

### 3.4 Launch Studio

On production main, Meteora DBC integration verifies a configured PoolConfig and discovers actual pool accounts. It is not yet an operational Meteora launchpad: create-pool, first-buy, swaps, fee claims and DAMM v2 migration are not enabled from the production UI.

PumpPortal/Pump.fun is a separate legacy launch route. It does not create a Meteora DBC pool and does not control DAMM v2 graduation.

## 4. Vault and on-chain architecture

Anchor vault and treasury source is present for engineering and test work. It is not a verified production Mainnet custody deployment and must not receive user funds. Automated swaps, fee movement and delegated execution remain unavailable until their instructions, account constraints, deployment identity, audit and recovery paths are independently verified.

## 5. Fees

The WELP 0.50% gross-input protocol fee and 60/40 post-epoch distribution are policy design, not active treasury revenue. A Jupiter referral fee is a distinct provider mechanism and does not, by itself, implement WELP's on-chain treasury or epoch distribution. Never infer that a fee was collected without an order, signature and reconciled destination evidence.

## 6. Meteora DBC release path

A production launch requires a security-reviewed dependency graph, independent partner-config review, browser-only mint/position signers, exact transaction simulation, wallet chain verification, full Devnet lifecycle evidence, resulting mint/pool/position lock verification and explicit release approval.

## 7. Risk disclosure

Digital-asset prices and liquidity can change rapidly. Transactions can fail, be delayed, incur fees or become irreversible. Third-party providers can be unavailable or change their APIs. Screening and scoring reduce some known risks but cannot detect every exploit, insider allocation, liquidity pull or market manipulation. Users must review every transaction in their wallet.
