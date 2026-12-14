# WELP UP — Solana Meteora DBC Launchpad

WELP UP is a non-custodial Solana launchpad interface built around **Meteora Dynamic Bonding Curve (DBC)**. It helps people discover configured DBC pools, inspect on-chain token and pool state, prepare creator metadata, view accrued DBC fees and read wallet-owned launchpad holdings.

**Production domain:** https://welpup.fun  
**Repository:** https://github.com/Alitiora-Initiative/WELP-UP

> **Current release:** WELP is pinned to Solana Devnet for Stage 1. The app provides on-chain read surfaces and creator metadata preparation. It does not currently create a pool, mint a token, buy, sell, claim fees or submit a DAMM v2 migration transaction.

## Product scope

| Route | Purpose |
|---|---|
| `/` | Launchpad discovery: new pools, active curves approaching graduation and migrated pools. |
| `/coins` | Searchable on-chain pool directory with filters, sorting and copyable mint addresses. |
| `/token/[mint]` | Token details: DBC reserves, price, migration progress, parsed swaps, holder accounts, mint authorities and fee telemetry. |
| `/launch` | Creator studio for token identity and public IPFS metadata preparation. It does not mint a token or create a pool. |
| `/rewards` | Read-only creator, partner and protocol fee telemetry decoded from DBC PoolState. |
| `/portfolio` | Connected wallet SOL and token holdings matched against the configured WELP DBC pool set. |
| `/system-status` | Helius, PoolConfig, Pinata, SOL/USD and transaction-release status. |
| `/safety`, `/docs`, `/whitepaper` | Product boundaries, technical documentation and protocol disclosures. |

## Architecture

- **Protocol:** Meteora's already-deployed Dynamic Bonding Curve program, with DAMM v2 graduation state read where available.
- **Wallet:** Solana Kit and Wallet Standard. The browser client selects the same cluster as `ACTIVE_CLUSTER`. WELP never asks for a seed phrase or private key.
- **RPC:** server-side Helius JSON-RPC using the existing `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` environment values. The public browser wallet client uses the public RPC for the active cluster; Helius credentials stay server-side.
- **Pool discovery:** validates the configured PoolConfig owner, discriminator and supported layout before discovering DBC VirtualPool accounts. The visible feed is bounded and does not invent sample tokens.
- **Token details:** recent swaps are parsed from transactions and reconciled against pool-vault token-balance changes. Candles are derived only from parsed swaps; a pool with no trades shows an empty state.
- **Prices:** DBC spot price is decoded from the on-chain Q64.64 square-root price using integer arithmetic. USD reference values use a public DEX Screener WSOL pair. Missing or invalid prices remain unavailable.
- **Metadata:** the browser uploads an image directly to Pinata using a short-lived signed URL; the server pins the metadata JSON using `PINATA_JWT`.
- **Storage:** no application database is required for the current read model. Solana RPC is authoritative for pool, mint, reserve and fee state.

## Configuration

Copy `.env.example` to `.env.local` and configure the existing server-side secrets:

```dotenv
HELIUS_RPC_URL=
HELIUS_API_KEY=
PINATA_JWT=
```

Public cluster and DBC configuration lives in `src/config/launchpad.ts`:

- `ACTIVE_CLUSTER` currently selects `devnet`.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` are public PoolConfig addresses and must be independently verified for their respective clusters.
- `PARTNER_FEE_CLAIMER` is a public address. It is not a private key.

Do not add a wallet private key, seed phrase or Helius credential to browser-visible environment variables.

## Development

Requirements: Node.js 24+ and npm.

```bash
npm ci
npm run dev
```

Quality checks:

```bash
npm run lint
npm run typecheck
npm run test:launchpad-contract
npm run test:meteora-dbc
npm run test:launchpad-directory
npm run test:launchpad-economics
npm run test:launchpad-metadata
npm run test:meteora-config-builder
npm run test:meteora-wallet
npm run test:solana-rpc-compat
npm run build
```

Useful operator scripts:

- `npm run launchpad:init` — inspect/prepare the configured Meteora DBC config through the documented operator flow.
- `npm run launchpad:devnet-e2e` — run the explicitly configured Devnet lifecycle certification.
- `npm run launchpad:claim-scan` — inspect DBC fee-claim readiness; it does not authorize a claim.
- `npm run launchpad:migrate-check` — inspect migration readiness; it does not submit a migration.

Read the relevant script and release requirements before running an operator command.

## Mainnet launch tiers (specification only)

The intended Mainnet product has two separate launch profiles, neither currently deployed or enabled:

| Tier | Intended graduation FDV | Supply target | Initial FDV target |
|---|---:|---|---:|
| Blitz | 35 SOL | Creator-selected positive supply, up to 1,000,000,000 tokens | 18 SOL |
| Titan | 85 SOL | Fixed 1,000,000,000 tokens | 28 SOL |

The current Devnet Stage 1 profile is a separate fixed-supply test harness: approximately 18 SOL initial FDV, approximately 128.5243 SOL graduation FDV and a **35 SOL DBC quote-reserve migration threshold**. That 35 SOL reserve threshold is **not a 35 SOL market-cap target**.

Blitz's variable-supply/FDV behavior must be proven with the current Meteora SDK and on-chain Devnet tests before it is offered. Titan requires its own verified curve/configuration. Keep Mainnet disabled, Mainnet PoolConfig addresses empty and the app pinned to Devnet until each tier passes its own release gates. See [docs/LAUNCH_TIERS.md](docs/LAUNCH_TIERS.md).

## Transaction boundary

The following remain disabled until the SDK dependency set passes production security review, the exact transaction is simulated on the intended cluster, Devnet lifecycle evidence is complete and all resulting accounts are independently decoded:

- DBC pool creation and atomic first buy;
- DBC buy and sell;
- creator and partner fee claims;
- DAMM v2 migration submission and permanent-liquidity-lock claims.

A displayed DBC migration flag is not proof that the resulting DAMM v2 position or escrow is permanently locked. Unknown account state must remain labelled unknown or unverified.

## Documentation

Start with [ROADMAP.md](ROADMAP.md), [LIMITS.md](LIMITS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/METEORA_DBC_INTEGRATION.md](docs/METEORA_DBC_INTEGRATION.md) and [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md).

WELP UP is an early-stage software interface for interacting with public blockchain data. Token launches and digital assets are high-risk. This repository is not an investment offer, independent security audit or guarantee of protocol outcomes.
