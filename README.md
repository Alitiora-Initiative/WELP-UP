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

The completed Devnet certification created or recovered both tier PoolConfigs and verified them field-by-field against the Meteora SDK. Its Blitz lifecycle created a test SPL token with an atomic **0.005 SOL** first buy, performed a **0.005 SOL** follow-up `swap2` buy, sold 10% of the available test-token balance, verified partner and creator quote-fee claims, checked live `/api/pools`, `/api/pools/[mint]` and `/api/pools/[mint]/candles` data, and independently checked spot price, FDV and quote-reserve progress. It constructed a DAMM v2 migration transaction for validation but **did not submit migration**; the Blitz test pool remained below the SDK-derived **14.617236932 SOL (14,617,236,932 lamports) quote-reserve threshold**. Titan's PoolConfig was independently verified on-chain; its full token/pool trading/API lifecycle remains a separate release gate.

Do not add a wallet private key, seed phrase or Helius credential to browser-visible environment variables.

## Development

Requirements: Node.js 24+ and npm.



The original tier specification is preserved: **Blitz** uses 18 SOL initial FDV and 35 SOL migration FDV with creator-selected positive whole-token supply up to one billion; **Titan** uses 28 SOL initial FDV and 85 SOL migration FDV with fixed one-billion supply.



Meteora's `migration_quote_threshold` is a separate quote-reserve amount. The SDK `buildCurveWithMarketCap` derives **14.617236932 SOL** for Blitz and **30.995538807 SOL** for Titan. The migration-supply shares are approximately 41.7635% for Blitz and 36.4653% for Titan. These are calculated outputs, not values manually overwritten into the config.



Meteora DBC supports base-token decimals **6, 7, 8 or 9**; decimals 1–5 are rejected by the current program/SDK. SOL/WSOL quote decimals remain 9. Each unique Blitz supply/decimal choice requires a matching immutable PoolConfig. Creator Studio previews the tier/supply/decimal selection; per-launch config provisioning and public launch signing remain disabled.



The builder derives the 20% to 100 bps fee schedule with Meteora `getFeeSchedulerParams`, then verifies the terminal whole-bps result with `calculateFeeSchedulerEndingBaseFeeBps`. The on-chain verifier compares the decoded fee fields to a fresh SDK build; it does not assume a reduction factor from documentation.

Shared economics: 0.01 SOL pool-creation fee (10% protocol / 90% partner), 20% exponential DBC fee over 120 one-slot periods with the SDK-derived reduction factor 246 (approximately 1.0068% raw; floored to 100 bps by the SDK), QuoteToken fee collection, 50/50 split of remaining post-protocol DBC fees, FixedBps100 DAMM v2 migration fee option (1.00%), and intended 50/50 permanently locked partner/creator LP positions. The actual LP lock is not claimed until the DAMM v2 position/escrow state is decoded.



See [docs/LAUNCH_TIERS.md](docs/LAUNCH_TIERS.md) for SDK math, exact reserve thresholds and release gates. Mainnet remains disabled.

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

The public certification archive preserves a historical Stage 1 record for an older fixed-supply PoolConfig that used a **35 SOL DBC quote-reserve threshold**. That record is retained as historical evidence only; it is not a current Blitz or Titan PoolConfig and must not be reused. The current verified tier configs use **14.617236932 SOL** for Blitz and **30.995538807 SOL** for Titan. Both quote-reserve thresholds are separate from their FDV targets.

The one-billion-token, six-decimal Blitz and Titan PoolConfigs have been independently verified on Devnet. Blitz completed the funded test lifecycle; Titan's separate token/pool buy-sell/API lifecycle remains a release gate. Blitz supports a positive whole-token supply up to one billion in the SDK builder and Creator Studio preview, but each supply/decimal selection requires its own immutable PoolConfig and on-chain verification. Public per-selection provisioning and launch signing remain disabled. Keep Mainnet disabled, both Mainnet PoolConfig addresses empty and the app pinned to Devnet. See [docs/LAUNCH_TIERS.md](docs/LAUNCH_TIERS.md).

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
