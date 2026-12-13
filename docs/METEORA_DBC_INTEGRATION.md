# Meteora Dynamic Bonding Curve integration

**Application status:** the public launchpad UI remains read-only for DBC transaction signing. A separate, manually dispatched Devnet-only Stage 1 workflow exercises config creation, launch, swaps and fee claims using the persistent `DEVNET_TEST_KEYPAIR` repository secret. Mainnet remains blocked until a successful funded Devnet certification is reviewed and separately approved.

## Public configuration

The public launchpad configuration is in `src/config/launchpad.ts`:

- `ACTIVE_CLUSTER`: defaults to `devnet`; `NEXT_PUBLIC_SOLANA_CLUSTER` can select `devnet` or `mainnet-beta`.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG`: cluster-specific PoolConfig addresses.
- `PARTNER_FEE_CLAIMER`: expected partner fee claimer public key.
- `DBC_CONFIG_ADDRESS`: backwards-compatible alias for the active cluster's PoolConfig address.
- `LAUNCHPAD_TARGETS`: requested launch profile and economics, not proof of a deployed config.

Both cluster addresses and the explicit partner claimer remain empty until on-chain initialization and verification. A blank config returns an empty discovery state. No DBC pool is fabricated to make the UI look populated.

## Existing runtime credentials

The runtime uses the existing secret names only:

- `HELIUS_RPC_URL`: server-only HTTPS JSON-RPC endpoint.
- `HELIUS_API_KEY`: server-only key, used when the URL is an API-keyless Helius host.
- `PINATA_JWT`: server-only token for public image/metadata pinning.

No new secret name, database or server-side signing key is introduced. Devnet RPC uses the existing `HELIUS_API_KEY` when available and otherwise falls back to the public Solana Devnet RPC endpoint. Mainnet RPC uses the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`; no additional RPC URL variable is read. The Vercel project environment inventory checked on 13 December 2026 did not contain `HELIUS_RPC_URL`, `HELIUS_API_KEY` or `PINATA_JWT`. Ordinary Devnet account reads can still use the public fallback, but Helius DAS metadata and Pinata uploads require those existing credentials.

## Implemented read paths

- `GET /api/pools`: fetches DBC VirtualPool accounts by program ID, config memcmp and published account size. Decodes reserves, Q64.64 spot price, mint supply, FDV, migration progress and fee accumulators. Edge cache: `s-maxage=5, stale-while-revalidate=10`.
- `GET /api/pools/[mint]`: retrieves one pool, recent signatures, parsed transactions, vault token-balance deltas, one-minute OHLC candles, mint/freeze authority state, largest token accounts and accrued fee fields. The token room currently refreshes this detail endpoint every 15 seconds. It does not yet expose a dedicated `/candles` subroute, multiple candle intervals or a TradingView Lightweight Charts integration.
- `POST /api/upload-metadata`: validates image metadata, creates a five-minute Pinata signed URL restricted to the image's declared byte count and MIME type, and pins the Metaplex JSON after the browser uploads the image directly to Pinata. A small multipart compatibility path is retained.
- SOL/USD reference prices are taken from public DEX Screener WSOL pairs (handling WSOL as either base or quote); token names, symbols and images use Helius DAS `getAssetBatch` for the actual pool mints.
- `GET /api/portfolio/[owner]`: reads wallet SOL and SPL/Token-2022 accounts, filtered against DBC pools under the configured PoolConfig.
- `GET /api/meteora-dbc/status` and `/api/meteora-dbc/pools`: compatibility routes now delegate to the canonical launchpad config/read APIs.

## Requested target profile — not fully verified

The target values are one billion fixed-supply SPL tokens at six decimals, WSOL quote token, 35 SOL migration quote-reserve threshold, 0.01 SOL pool creation fee with intended 90/10 partner/Meteora split, exponential anti-sniper fee starting at 20% and decaying to approximately 0.9945% over 120 one-slot periods (reduction factor 247), quote-token fee collection, 50/50 creator/partner split of the non-protocol share, and intended 50/50 permanent-lock allocation.

Meteora takes its protocol fee share before creator/partner division. Thus the intended 50/50 creator/partner allocation of the remaining 80% is 40% of gross trading fees each. Actual account layout and on-chain values always take precedence over this target description.

The current PoolConfig decoder checks Meteora program ownership, discriminator and the published 1,048-byte layout. It validates WSOL quote mint, DAMM v2 migration, zero migration-fee percentages and base-token graduation threshold, the approximate 18 SOL initial and 128.5243 SOL graduation FDV derived from the configured Q64.64 start/migration prices, a non-empty ascending liquidity curve, no additional liquidity vesting, quote-token fee collection, slot activation, standard SPL token type, six decimals, fixed one-billion-token supply before and after migration, a non-default leftover receiver, immutable token authority, 50/50 creator trading-fee split, 50/50 permanently locked LP percentages with no unlocked LP share, 0.01 SOL pool-creation fee, and the 20% exponential fee schedule over 120 one-slot periods with reduction factor 247. Meteora enforces the pool-creation fee split (90% partner / 10% protocol). Passing these read-profile checks still does not prove the resulting DAMM v2 position/escrow state or enable transaction signing.

## On-chain history and migration

Trade tape and candles are derived from parsed transactions by comparing the DBC base/quote vault token balances before and after a successful transaction. If no valid trades are found, the UI reports “Awaiting First Trade”. Total mint supply is shown as FDV; it must not be described as circulating market cap.

The DBC migrated flag is not proof of 100% permanent locking. DAMM v2 position/escrow accounts and lock parameters must be read and verified separately before displaying any locked-liquidity badge.

## Transaction release gate

All end-user/browser signing actions remain disabled:

- Public UI pool creation and mint signer submission.
- Public UI atomic first-buy.
- Public UI DBC buy/sell swaps.
- Public UI creator/partner fee claims.
- Public UI manual DAMM v2 migration.
- Portfolio quick-sell.

The isolated GitHub Actions Devnet workflow is a certification harness, not a public transaction feature. It uses only Devnet, requires at least 50,000,000 lamports (0.05 Devnet SOL), and tests an atomic first buy of 0.005 SOL, a second 0.005 SOL `swap2` buy, a `swap2` sell, live pool/candles APIs and both fee-claim methods. It does not submit DAMM v2 migration. The workflow must pass before Mainnet work can be considered; `ACTIVE_CLUSTER` stays `devnet` and `MAINNET_DBC_CONFIG` stays empty in this stage.

## Operator scripts

- `npm run launchpad:devnet-keypair:init`: one-time local bootstrap. With GitHub CLI authenticated to the repository, it generates a Devnet-only Solana keypair in memory and sends its JSON byte array to `gh secret set DEVNET_TEST_KEYPAIR` via stdin. It refuses to overwrite an existing secret, does not write a keypair file, and prints only the public address.
- `npm run launchpad:init`: validates a public PoolConfig address. It does not create an account or use `PARTNER_PRIVATE_KEY`.
- `npm run launchpad:claim-scan`: prints on-chain partner/creator/protocol accrued fee totals. It submits no claim transaction.
- `npm run launchpad:migrate-check -- <base-mint>`: reads quote reserve and threshold. It submits no migration transaction.

The GitHub Actions runner cannot create its own repository secret using its default `GITHUB_TOKEN`. If `DEVNET_TEST_KEYPAIR` is absent, run the bootstrap command once from a machine with GitHub CLI authenticated and repository secret-write access. The workflow then reuses that same signer on every rerun. Never paste or print the secret value.
