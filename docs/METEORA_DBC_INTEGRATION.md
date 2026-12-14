# Meteora Dynamic Bonding Curve integration

**Application status:** the public launchpad UI remains read-only for DBC transaction signing. A separate, manually dispatched Devnet-only Stage 1 workflow exercises config creation, launch, swaps and fee claims using the persistent `DEVNET_TEST_KEYPAIR` repository secret. Mainnet remains blocked until a successful funded Devnet certification is reviewed and separately approved.

## Public configuration

The public launchpad configuration is in `src/config/launchpad.ts`:

- `ACTIVE_CLUSTER`: pinned in source to `devnet` for Stage 1. A public environment variable does not override this constant.
- `DEVNET_DBC_CONFIG` / `MAINNET_DBC_CONFIG`: Blitz PoolConfig addresses.
- `DEVNET_TITAN_DBC_CONFIG` / `MAINNET_TITAN_DBC_CONFIG`: Titan PoolConfig addresses.
- `PARTNER_FEE_CLAIMER`: the existing Mainnet Trust Wallet public address. The isolated Devnet workflow sets the Devnet PoolConfig fee claimer to the persistent test signer without changing this Mainnet constant.
- `DBC_CONFIG_ADDRESS`: backwards-compatible alias for the active cluster's PoolConfig address.
- `LAUNCHPAD_TARGETS`: requested launch profile and economics, not proof of a deployed config.

The current Devnet Blitz PoolConfig is `B8sk5nvDhN4hjMkiqeHijDuEVQX72dprzm2nQyqyuF84`; the Devnet Titan PoolConfig is `FYvj6o93qChSM8QJxxyRZLQxCZMQmfb46w61faMTx1PC`. Both were created or recovered and verified field-by-field against the Meteora SDK on 14 December 2026. `MAINNET_DBC_CONFIG` and `MAINNET_TITAN_DBC_CONFIG` remain empty. `PARTNER_FEE_CLAIMER` remains the configured Mainnet public address. If an active config is blank or fails validation, discovery returns an empty state; no DBC pool is fabricated.

## Existing runtime credentials

The runtime uses the existing secret names only:

- `HELIUS_RPC_URL`: server-only HTTPS JSON-RPC endpoint.
- `HELIUS_API_KEY`: server-only key, used when the URL is an API-keyless Helius host.
- `PINATA_JWT`: server-only token for public image/metadata pinning.

No new secret name, database or server-side signing key is introduced. Devnet RPC uses the existing `HELIUS_API_KEY` when available and otherwise falls back to the public Solana Devnet RPC endpoint. Mainnet RPC uses the existing `HELIUS_RPC_URL` or `HELIUS_API_KEY`; no additional RPC URL variable is read. Ordinary Devnet account reads can use the public fallback, while Helius DAS metadata and Pinata uploads require their existing credentials to be configured in the relevant server environment. No credential value belongs in source control or browser-visible variables.

## Stage 1 on-chain config verification and interrupted-run recovery

The Devnet E2E runner uses the persistent `DEVNET_TEST_KEYPAIR` GitHub Actions secret. Private key bytes are held in process memory only, never written to a keypair file, workflow artifact or repository, and zeroed before exit.

Before creating a PoolConfig, the runner follows a recovery-first sequence:

1. If `DEVNET_DBC_CONFIG` is already populated, fetch that exact account and verify it. A missing or mismatched account stops the workflow; it is not silently replaced.
2. If the public constant is blank, inspect the persistent signer's recent confirmed transaction history for a Meteora DBC account with the PoolConfig discriminator and program owner.
3. Decode each candidate and check the expected signer as fee claimer, native SOL/WSOL quote mint, DAMM v2 migration, exponential scheduler values, pool-creation fee, exact tier-specific SDK quote threshold (14.617236932 SOL Blitz or 30.995538807 SOL Titan) and QuoteToken collection.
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

## Blitz and Titan tier profiles



The original product FDV specification is preserved: Blitz uses 18 SOL initial FDV to 35 SOL migration FDV; Titan uses 28 SOL initial FDV to 85 SOL migration FDV. The Meteora SDK derives separate quote-reserve thresholds: 14.617236932 SOL for Blitz and 30.995538807 SOL for Titan when DBC migration fee, token vesting and leftover supply are zero.



The SDK migration-supply shares are approximately 41.7635340942% for Blitz and 36.4653397730% for Titan. These differ by tier and must not be replaced by a universal 80/20 split. The balance is sold through the curve.



Both tiers use immutable PoolConfigs encoding supply and decimals. Blitz accepts creator-selected positive whole-token supply up to one billion; Titan is fixed at one billion. Meteora DBC supports base decimals 6, 7, 8 or 9; SOL/WSOL quote decimals remain 9. Every different supply/decimal selection requires its own config and a fresh rent estimate.



Stage 1 creates/verifies both Devnet tier configs. The full pool creation, first buy, follow-up buy, sell, fee claims and API/candle lifecycle currently run only on Blitz. Titan receives exact on-chain PoolConfig verification but still needs its own complete trading/API lifecycle.



The DAMM v2 fixed-fee setting uses `MigrationFeeOption.FixedBps100` (1.00%). DBC migration fee percentages remain zero. The workflow constructs but does not submit a DAMM v2 migration transaction; actual position/escrow state must be inspected before stating LP is permanently locked.



No Mainnet tier config is deployed or enabled. Do not change `ACTIVE_CLUSTER`, add Mainnet config addresses or enable browser signing as part of Devnet certification.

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

The isolated GitHub Actions Devnet workflow is a certification harness, not a public transaction feature. It uses only Devnet, requires at least 50,000,000 lamports (0.05 Devnet SOL), and tests an atomic first buy of 0.005 SOL, a second 0.005 SOL `swap2` buy, a `swap2` sell, live pool/candles APIs and both fee-claim methods. It does not submit DAMM v2 migration. The exact-tier Devnet workflow has passed for the currently configured one-billion-token, six-decimal Blitz and Titan profiles. This is operator-only certification evidence, not a public transaction feature. Titan's separate pool/trading/API lifecycle, other Blitz supply/decimal combinations, DAMM v2 migration/position inspection and production approvals remain release gates. `ACTIVE_CLUSTER` stays `devnet`; both Mainnet config constants stay empty.

## Operator scripts

- `npm run launchpad:devnet-keypair:init`: one-time local bootstrap. With GitHub CLI authenticated to the repository, it generates a Devnet-only Solana keypair in memory and sends its JSON byte array to `gh secret set DEVNET_TEST_KEYPAIR` via stdin. It refuses to overwrite an existing secret, does not write a keypair file, and prints only the public address.
- `npm run launchpad:init`: validates a public PoolConfig address. It does not create an account or use `PARTNER_PRIVATE_KEY`.
- `npm run launchpad:claim-scan`: prints on-chain partner/creator/protocol accrued fee totals. It submits no claim transaction.
- `npm run launchpad:migrate-check -- <base-mint>`: reads quote reserve and threshold. It submits no migration transaction.

The GitHub Actions runner cannot create its own repository secret using its default `GITHUB_TOKEN`. If `DEVNET_TEST_KEYPAIR` is absent, run the bootstrap command once from a machine with GitHub CLI authenticated and repository secret-write access. The workflow then reuses that same signer on every rerun. Never paste or print the secret value.
