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
3. Decode each candidate and check the expected signer as fee claimer, native SOL/WSOL quote mint, DAMM v2 migration, exponential scheduler values, pool-creation fee, exact tier-specific quote threshold (30 SOL Blitz or 85 SOL Titan) and QuoteToken collection.
4. Verify the on-chain dynamic-fee disabled state using `poolFees.dynamicFee.initialized === 0`. Meteora serializes `DynamicFeeConfig` as an inline struct even when it is disabled, so object non-nullness is not an enabled/disabled test.
5. Reuse the first matching verified config. Create a new config only if no matching account is present in the recent history. If a candidate account is found but cannot be decoded or fails validation, fail closed rather than creating a duplicate.

The account discriminator is checked before SDK decoding; the DBC program owner and the full decoded config are both verified. This recovery path is intended to resume after a run that submitted a config-creation transaction but stopped before saving its public address. It does not recover a signer secret and does not expose one.

Before creating a test pool, the runner also scans the signer's recent confirmed transactions for DBC VirtualPool or transfer-hook pool accounts. Pool PDAs are also derived from confirmed DBC transaction token-balance metadata when the RPC has not yet indexed the pool account. It requires the DBC program owner, a recognized pool discriminator, successful SDK decoding, the verified config address, the persistent payer as creator, a non-migrated state and positive base/quote reserves. Exactly one matching pool is reused; multiple or incomplete matches fail closed. When transaction metadata proves a pool PDA should exist but the account is still unavailable or invalid, the runner stops instead of submitting another pool-creation transaction. After a fresh atomic create-and-first-buy confirmation, the signature, expected pool PDA and mint are printed before read-back. SDK/account reads are retried up to ten times, with the final RPC visibility/owner/data diagnostic included if verification still fails. This prevents an ordinary rerun from creating another pool after the first transaction already succeeded.

On complete Stage 1 success, the manual workflow publishes `public/launchpad/devnet-certifications.json` containing only public addresses, signatures and the successful test status. The `/coins` page displays the mint and pool with cluster-pinned Devnet explorer links and an explicit `DEVNET · TEST ONLY` disclosure. The archive is not generated by failed or partial runs and is kept when a separate Mainnet config is later introduced.

The certification workflow preserves all remote branches. Branch cleanup is separate repository maintenance and is not a side effect of running Devnet tests.

## Implemented read paths

- `GET /api/pools`: fetches DBC VirtualPool accounts by program ID, config memcmp and published account size. Decodes reserves, Q64.64 spot price, mint supply, FDV, migration progress and fee accumulators. Edge cache: `s-maxage=5, stale-while-revalidate=10`.
- `GET /api/pools/[mint]`: retrieves one pool, recent signatures, parsed transactions, vault token-balance deltas, one-minute OHLC candles, mint/freeze authority state, largest token accounts and accrued fee fields. The token room currently refreshes this detail endpoint every 15 seconds. It does not yet expose a dedicated `/candles` subroute, multiple candle intervals or a TradingView Lightweight Charts integration.
- `POST /api/upload-metadata`: validates image metadata, creates a five-minute Pinata signed URL restricted to the image's declared byte count and MIME type, and pins the Metaplex JSON after the browser uploads the image directly to Pinata. A small multipart compatibility path is retained.
- SOL/USD reference prices are taken from public DEX Screener WSOL pairs (handling WSOL as either base or quote); token names, symbols and images use Helius DAS `getAssetBatch` for the actual pool mints.
- `GET /api/portfolio/[owner]`: reads wallet SOL and SPL/Token-2022 accounts, filtered against DBC pools under the configured PoolConfig.
- `GET /api/meteora-dbc/status` and `/api/meteora-dbc/pools`: compatibility routes now delegate to the canonical launchpad config/read APIs.

## Stage 1 and Mainnet tier profiles



The Devnet certification harness now creates/verifies both one-billion-token, six-decimal Blitz and Titan PoolConfigs. The full pool, buy/sell, fee-claim and API lifecycle currently runs on Blitz. It uses the **Blitz 16× profile** at one billion SPL tokens and six base decimals: 9.375 SOL initial FDV, 150 SOL migration FDV and an SDK-derived 30 SOL quote-reserve threshold. The SDK output is never overwritten.



The Mainnet product has two separate target profiles:



- **Blitz:** 30 SOL migration quote-reserve threshold, 9.375 SOL initial FDV and 150 SOL migration FDV. Creators may choose positive whole-token supply up to one billion.

- **Titan:** 85 SOL migration quote-reserve threshold, 26.5625 SOL initial FDV and 425 SOL migration FDV. Supply is fixed at one billion.

- Both tiers support Meteora base decimals 6, 7, 8 or 9. SOL/WSOL quote decimals are 9.



With no migration fee, locked token vesting or leftover supply, the SDK derives a 20% migration token-supply share for both 16× profiles. The 80/20 curve/migration allocation is distinct from the 50/50 partner/creator permanent LP position allocation.



buildCurveWithMarketCap derives the migration threshold from the valuation inputs. Unit tests require exactly 30,000,000,000 lamports for Blitz and 85,000,000,000 lamports for Titan, and the SDK-reported migration supply share must be 20%. The Devnet verifier compares actual PoolConfig thresholds, prices, curve points, raw supply, decimals and fee settings against SDK output.



Meteora DBC does not support base decimals 1–5. Since the selected supply and decimals are encoded into the immutable PoolConfig, each distinct Blitz supply/decimal combination requires a matching PoolConfig; that config account rent must be included in the creator's cost preview. The Creator Studio currently previews these selections only. Per-launch config provisioning and pool-creation signing remain disabled.



The migrated DAMM v2 fee uses MigrationFeeOption.FixedBps100 (1.00%). The DBC migration fee percentage remains zero; these are separate settings. Stage 1 builds but does not submit the migration transaction. Actual DAMM v2 position/escrow accounts must be verified before claiming the LP is permanently locked.



No Mainnet tier config is deployed or enabled. Do not change ACTIVE_CLUSTER, add Mainnet config addresses or enable browser signing as part of this Devnet certification.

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
