# Meteora Dynamic Bonding Curve integration

**Application status:** the public launchpad UI remains read-only for DBC transaction signing. A separate, manually dispatched Devnet-only Stage 1 workflow exercises config creation, launch, swaps and fee claims using the persistent `DEVNET_TEST_KEYPAIR` repository secret. Mainnet remains blocked until a successful funded Devnet certification is reviewed and separately approved.

## Public configuration

The public launchpad configuration is in `src/config/launchpad.ts`:

- `ACTIVE_CLUSTER`: pinned in source to `devnet` for Stage 1. A public environment variable does not override this constant.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG`: cluster-specific PoolConfig addresses.
- `PARTNER_FEE_CLAIMER`: the existing Mainnet Trust Wallet public address. The isolated Devnet workflow sets the Devnet PoolConfig fee claimer to the persistent test signer without changing this Mainnet constant.
- `DBC_CONFIG_ADDRESS`: backwards-compatible alias for the active cluster's PoolConfig address.
- `LAUNCHPAD_TARGETS`: requested launch profile and economics, not proof of a deployed config.

`DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` remain empty until their respective on-chain PoolConfig accounts are independently initialized and verified. `PARTNER_FEE_CLAIMER` remains the configured Mainnet public address. A blank active config returns an empty discovery state. No DBC pool is fabricated to make the UI look populated.

## Existing runtime credentials

The runtime uses the existing secret names only:

- `HELIUS_RPC_URL`: server-only HTTPS JSON-RPC endpoint.
- `HELIUS_API_KEY`: server-only key, used when the URL is an API-keyless Helius host.
- `PINATA_JWT`: server-only token for public image/metadata pinning.

No new secret name, database or server-side signing key is introduced. Devnet RPC uses the existing `HELIUS_API_KEY` when available and otherwise falls back to the public Solana Devnet RPC endpoint. Mainnet RPC uses the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`; no additional RPC URL variable is read. The Vercel project environment inventory checked on 13 December 2026 did not contain `HELIUS_RPC_URL`, `HELIUS_API_KEY` or `PINATA_JWT`. Ordinary Devnet account reads can still use the public fallback, but Helius DAS metadata and Pinata uploads require those existing credentials.

## Stage 1 on-chain config verification and interrupted-run recovery

The Devnet E2E runner uses the persistent `DEVNET_TEST_KEYPAIR` GitHub Actions secret. Private key bytes are held in process memory only, never written to a keypair file, workflow artifact or repository, and zeroed before exit.

Before creating a PoolConfig, the runner follows a recovery-first sequence:

1. If `DEVNET_DBC_CONFIG` is already populated, fetch that exact account and verify it. A missing or mismatched account stops the workflow; it is not silently replaced.
2. If the public constant is blank, inspect the persistent signer's recent confirmed transaction history for a Meteora DBC account with the PoolConfig discriminator and program owner.
3. Decode each candidate and check the expected signer as fee claimer, native SOL/WSOL quote mint, DAMM v2 migration, exponential scheduler values, pool-creation fee, 35 SOL quote threshold and QuoteToken collection.
4. Verify the on-chain dynamic-fee disabled state using `poolFees.dynamicFee.initialized === 0`. Meteora serializes `DynamicFeeConfig` as an inline struct even when it is disabled, so object non-nullness is not an enabled/disabled test.
5. Reuse the first matching verified config. Create a new config only if no matching account is present in the recent history. If a candidate account is found but cannot be decoded or fails validation, fail closed rather than creating a duplicate.

The account discriminator is checked before SDK decoding; the DBC program owner and the full decoded config are both verified. This recovery path is intended to resume after a run that submitted a config-creation transaction but stopped before saving its public address. It does not recover a signer secret and does not expose one.

Before creating a test pool, the runner also scans the signer's recent confirmed transactions for DBC VirtualPool or transfer-hook pool accounts. Pool PDAs are also derived from confirmed DBC transaction token-balance metadata when the RPC has not yet indexed the pool account. It requires the DBC program owner, a recognized pool discriminator, successful SDK decoding, the verified config address, the persistent payer as creator, a non-migrated state and positive base/quote reserves. Exactly one matching pool is reused; multiple or incomplete matches fail closed. When transaction metadata proves a pool PDA should exist but the account is still unavailable or invalid, the runner stops instead of submitting another pool-creation transaction. After a fresh atomic create-and-first-buy confirmation, the signature, expected pool PDA and mint are printed before read-back. SDK/account reads are retried up to ten times, with the final RPC visibility/owner/data diagnostic included if verification still fails. This prevents an ordinary rerun from creating another pool after the first transaction already succeeded.

On complete Stage 1 success, the manual workflow publishes `public/launchpad/devnet-certifications.json` containing only public addresses, signatures and the successful test status. The `/coins` page displays the mint and pool with cluster-pinned Devnet explorer links and an explicit `DEVNET · TEST ONLY` disclosure. The archive is not generated by failed or partial runs and is kept when a separate Mainnet config is later introduced.

The certification workflow preserves all remote branches. Branch cleanup is separate repository maintenance and is not a side effect of running Devnet tests.

## Implemented read paths

- `GET /api/pools`: fetches DBC VirtualPool accounts by program ID, config memcmp and published account size. Decodes reserves, Q64.64 spot price, mint supply, FDV, migration progress and fee accumulators. Edge cache: `s-maxage=5, stale-while-revalidate=10`.
- `GET /api/pools/[mint]`: retrieves one pool, recent signatures, parsed transactions, vault token-balance deltas, one-minute OHLC candles, mint/freeze authority state, largest token accounts and accrued fee fields. The token detail view refreshes this endpoint every 15 seconds. The dedicated `GET /api/pools/[mint]/candles` subroute delegates to the same sourced detail read, validates the mint, and returns its verified one-minute candles. Multiple candle intervals and TradingView Lightweight Charts are not part of the current interface.
- `POST /api/upload-metadata`: validates image metadata, creates a five-minute Pinata signed URL restricted to the image's declared byte count and MIME type, and pins the Metaplex JSON after the browser uploads the image directly to Pinata. A small multipart compatibility path is retained.
- SOL/USD reference prices are taken from public DEX Screener WSOL pairs (handling WSOL as either base or quote); token names, symbols and images use Helius DAS `getAssetBatch` for the actual pool mints.
- `GET /api/portfolio/[owner]`: reads wallet SOL and SPL/Token-2022 accounts, filtered against DBC pools under the configured PoolConfig.
- `GET /api/meteora-dbc/status` and `/api/meteora-dbc/pools`: compatibility routes now delegate to the canonical launchpad config/read APIs.

## Requested target profile — not fully verified

The target values are one billion fixed-supply SPL tokens at six decimals, WSOL quote token, 35 SOL migration quote-reserve threshold, 0.01 SOL pool creation fee with intended 90/10 partner/Meteora split, exponential anti-sniper fee starting at 20% and decaying to approximately 0.9945% over 120 one-slot periods (reduction factor 247), quote-token fee collection, 50/50 creator/partner split of the non-protocol share, and intended 50/50 permanent-lock allocation.

Meteora takes its protocol fee share before creator/partner division. Thus the intended 50/50 creator/partner allocation of the remaining 80% is 40% of gross trading fees each. Actual account layout and on-chain values always take precedence over this target description.

The current PoolConfig decoder checks Meteora program ownership, discriminator and the published 1,048-byte layout. The Stage 1 runner additionally checks the inline dynamic-fee struct's `initialized` byte equals `0` to prove separate volatility fees are disabled. It validates WSOL quote mint, DAMM v2 migration, zero migration-fee percentages and base-token graduation threshold, the approximate 18 SOL initial and 128.5243 SOL graduation FDV derived from the configured Q64.64 start/migration prices, a non-empty ascending liquidity curve, no additional liquidity vesting, quote-token fee collection, slot activation, standard SPL token type, six decimals, fixed one-billion-token supply before and after migration, a non-default leftover receiver, immutable token authority, 50/50 creator trading-fee split, 50/50 permanently locked LP percentages with no unlocked LP share, 0.01 SOL pool-creation fee, and the 20% exponential fee schedule over 120 one-slot periods with reduction factor 247. Meteora enforces the pool-creation fee split (90% partner / 10% protocol). Passing these read-profile checks still does not prove the resulting DAMM v2 position/escrow state or enable transaction signing.

## FDV and quote-reserve terminology

Meteora's DBC `migration_quote_threshold` is a quote-token reserve threshold, not a market-cap or FDV target. The current Stage 1 Devnet harness uses a 35 SOL quote-reserve threshold and an approximately 128.5243 SOL graduation FDV; this is **not a 35 SOL graduation market-cap target**. The future Mainnet Blitz and Titan FDV targets are separate specifications in [LAUNCH_TIERS.md](LAUNCH_TIERS.md), and remain undeployed/disabled until their curve math and PoolConfig accounts are independently verified.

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
- `npm run launchpad:init`: validates a public PoolConfig address. It does not create an account or sign a transaction.
- `npm run launchpad:claim-scan`: prints on-chain partner/creator/protocol accrued fee totals. It submits no claim transaction.
- `npm run launchpad:migrate-check -- <base-mint>`: reads quote reserve and threshold. It submits no migration transaction.

The GitHub Actions runner cannot create its own repository secret using its default `GITHUB_TOKEN`. If `DEVNET_TEST_KEYPAIR` is absent, run the bootstrap command once from a machine with GitHub CLI authenticated and repository secret-write access. The workflow then reuses that same signer on every rerun. Never paste or print the secret value.


## Stage 1 harness profile — separate from Mainnet tiers

The current Devnet certification harness is intentionally a fixed one-billion-token test profile at six decimals, with approximately 18 SOL initial FDV, approximately 128.5243 SOL graduation FDV and a 35 SOL **quote-reserve migration threshold**. This value is used to test the DBC lifecycle. It is not a 35 SOL graduation market-cap target and must not be labelled as Blitz.

The corrected Mainnet product targets are documented in [LAUNCH_TIERS.md](LAUNCH_TIERS.md):

- **Blitz:** 35 SOL graduation FDV, with a creator-selected positive supply up to one billion tokens. Its custom-supply and fixed-FDV behavior must be proven against Meteora's actual SDK and on-chain config model before launch.
- **Titan:** 85 SOL graduation FDV, with the standard fixed one-billion-token supply.
- The original blueprint's 18 SOL Blitz and 28 SOL Titan initial FDV values remain target inputs to validate, not deployed settings.

Meteora's `migration_quote_threshold` is the quote-token reserve at which a DBC pool graduates. It is not a market-cap value. The SDK `buildCurveWithMarketCap` takes token supply, initial market cap and migration market cap, then derives curve values and the quote threshold. When fixed supply is supplied to the builder, it writes pre- and post-migration supply into the resulting PoolConfig. Consequently, the current fixed-supply Stage 1 profile is not a custom-supply Blitz implementation.

The intended shared Mainnet economics are 0.01 SOL pool creation fee with the Meteora 90/10 split, QuoteToken fee collection, 20% exponential fee over 120 one-slot periods using factor 247 (approximately 0.9945% at period 120), and a 50/50 creator/partner split of the remaining post-protocol DBC trading fee. The intended graduated DAMM v2 swap fee is 1.00% (100 bps), not the Stage 1 builder's current migrated-pool fee option. The intended LP position allocation is 50/50 permanently locked for partner and creator, subject to later inspection of the actual DAMM v2 position/escrow state.

These are Mainnet design targets only. No Mainnet tier config is currently deployed or enabled. Do not change `ACTIVE_CLUSTER`, add Mainnet config addresses, or enable browser signing as part of this Stage 1 certification fix.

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
