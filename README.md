# WELP UP

[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e)](LICENSE) [![Solana](https://img.shields.io/badge/Solana-wallet--signed-111111)](https://solana.com)

**WELP UP is a browser-based Solana market research and wallet-signed trading console.** It brings live market discovery, deterministic signal screening, token research, Jupiter swap review, public wallet/portfolio reads and a staged Meteora Launch Studio into one interface.

Production: https://welpup.fun · Source: https://github.com/Alitiora-Initiative/WELP-UP

This repository documents the software that is actually present. A roadmap, source scaffold, preview branch or protocol design is not proof that a feature is live.

## Product map

| Surface | Current implementation |
|---|---|
| Markets and signals | Jupiter Tokens API v2 market data with the versioned `welp-market-quality-v2` weighted score on a 0–100 scale, an 80-point eligibility floor, and separate Watch/Blocked outcomes. Missing trade-count inputs do not receive artificial positive points; unavailable provider data stays unavailable. |
| Manual swap desk | Jupiter Swap API v2 order review. The selected browser wallet signs; WELP does not take custody of wallet keys or trade unattended. |
| Buy sizing | No WELP per-buy upper amount is imposed on the manual Jupiter swap field. Input is parsed into exact raw units and must fit Solana's u64 instruction representation. The connected wallet must cover the requested SOL and current 0.003 SOL network-fee reserve; route liquidity, token screening, quote validity, slippage and price impact still apply. |
| Token research | Public wallet/token information and configured provider data. Third-party availability and indexing are not guaranteed. |
| AI market analyst | A one-request, read-only market explanation surface. It receives a bounded market snapshot and has no wallet, signer or transaction tools. |
| Meteora Launch Studio | On main, verified DBC PoolConfig and pool discovery plus a creator draft/review surface. Meteora transaction creation, wallet submission and graduation are not enabled in the production branch. |
| Legacy Pump launch | A separate PumpPortal/Pump.fun user-signed route. It is not Meteora DBC and does not use Meteora's partner PoolConfig or DAMM v2 migration. |
| Vault and on-chain programs | Anchor source, tests and policy design are present. The programs are not deployed/audited as a production custody product; deposits and automated swaps must remain unavailable. |

## Important release boundaries

- **Wallet control:** supported transfers require the connected wallet's own signature. Never request, upload or log a seed phrase or private key.
- **Manual swaps:** the order API fails closed when Webacy cannot clear a token or when the server-owned Jupiter referral configuration is absent/invalid. The exact returned transaction, fee details and quote must be reviewed before signing.
- **No hidden buy ceiling:** the manual Jupiter swap path does not impose an arbitrary fixed WELP per-buy ceiling. This is not permission to spend beyond the wallet balance, Solana amount representation, price-impact gate, configured risk checks or available route liquidity.
- **Fee distinction:** a configured Jupiter referral fee is not the proposed WELP on-chain treasury fee. The 0.50% WELP fee and 60/40 14-day distribution are policy design only until a deployed, verified instruction actually collects and settles them.
- **Meteora:** the production main branch is read-only for DBC discovery. The separate SDK transaction engineering branch is experimental, has not passed its security/dependency release gate or full Devnet lifecycle certification, and is not a production launch path.
- **Vault:** the Anchor source is not a verified Mainnet program. Do not send funds to sample program IDs or derived addresses.
- **Provider truth:** no mock prices, synthetic volume, fabricated balances, fake fills or placeholder market data may be represented as live.

## Architecture

The web application uses Next.js/React/TypeScript and the Solana Kit wallet-standard integration. Server routes proxy/validate provider requests; they must not receive private wallet keys. Solana market data and transactions are distinct boundaries:

1. **Read path:** provider APIs and public RPC account reads, with freshness/error states.
2. **Decision path:** the `welp-market-quality-v2` weighted scorer returns 0–100, with an 80-point eligibility floor and distinct Watch/Blocked states. Missing trade counts earn no positive score. The AI analyst can explain available data but cannot change eligibility or authorize a transaction.
3. **Execution path:** a validated Jupiter order is handed to the connected browser wallet for user approval. Server routes do not sign for the user.
4. **Launch path:** Meteora DBC configuration/pool discovery is separated from the legacy PumpPortal route. Mainnet transaction enablement requires independently reviewed partner config, audited SDK/dependencies, Devnet lifecycle evidence and explicit release approval.
5. **On-chain source:** Anchor vault/treasury scaffolds are separately tested and remain undeployed.

See docs/README.md for the authoritative documentation index, docs/ARCHITECTURE.md for the system map and docs/RELEASE_GATES.md for the release contract.

## Local development

Requirements: Node.js 24, npm, Rust/Cargo and an Anchor-compatible Solana toolchain for on-chain source work.

    npm ci
    npm run lint
    npm run typecheck
    npm run test:product-contract
    npm run build

Project CI runs the Node checks plus secret scanning, dependency audit, and Rust formatting/Clippy/unit/host-integration compilation. A passing web build does not prove that a wallet transaction succeeds on Devnet or Mainnet.

For Solana local/Devnet work, configure matching wallet-chain and RPC variables using .env.example. Keep private RPC/provider credentials server-side. Never commit secrets.

## Contributions

Open a focused pull request with a clear scope, source links for protocol/API assumptions, regression tests and updated documentation. Do not merge merely to close a PR: release checks must pass, security findings must be resolved or explicitly gated, and a feature must not be described as live before its production evidence exists.

Digital assets can lose all value. WELP UP is software, not an investment adviser, broker, custodian or guarantee of execution.
