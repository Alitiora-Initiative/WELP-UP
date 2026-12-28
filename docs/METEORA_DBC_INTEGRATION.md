# Meteora Dynamic Bonding Curve integration

**Release note — 28 December 2026:** the all-verified-pool partner trading-fee permission is enabled in the reviewed source branch, but is not live on Production until that branch passes CI, is merged and is deployed through the protected workflow. Verify the live `/api/status` release SHA and individual claim flags after release.

**Application status:** the live application wallet and RPC are Mainnet-only. Creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled in the code path through live quotes, simulation, exact wallet-message/signature checks, explicit wallet approval and on-chain read-back. The partner-only Admin flow displays finalized Blitz and Titan records with separate expense breakdowns and no repeat-create controls; both shared partner profiles are closed to further setup. Admin does not launch tokens. Mainnet DBC buys and sells are enabled for verified, non-graduated WELP pools. Mainnet creator trading-fee claims are enabled in the current source for each verified pool's original on-chain creator, subject to complete discovery, live authority and balance checks, exact SDK transaction reconstruction, simulation, wallet signature and confirmed receipt. WELP platform pool-creation-fee claims are separately enabled across verified pools for the configured platform wallet and require a manual, wallet-approved claim. Partner DBC trading-fee claims are enabled across verified, non-migrated WELP pools for the configured WELP partner wallet; the old one-pool pilot restriction is retired. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md for the full evidence boundary. The 18 December creator launch and first-buy receipt is recorded, but standalone buy/sell and broader wallet/device certification remain distinct checks. Historical Devnet receipts remain test evidence only.

## Public configuration

The public launchpad configuration is in `src/config/launchpad.ts`:

- `ACTIVE_CLUSTER`: pinned in source to `mainnet-beta` for the live app. A public environment variable does not override this constant.
- `DEVNET_DBC_CONFIG` / `MAINNET_DBC_CONFIG`: Blitz PoolConfig addresses.
- `DEVNET_TITAN_DBC_CONFIG` / `MAINNET_TITAN_DBC_CONFIG`: Titan PoolConfig addresses.
- `PARTNER_FEE_CLAIMER`: the existing Mainnet Trust Wallet public address. The isolated Devnet workflow sets the Devnet PoolConfig fee claimer to the persistent test signer without changing this Mainnet constant.
- `DBC_CONFIG_ADDRESS`: backwards-compatible alias for the active cluster's PoolConfig address.
- `LAUNCHPAD_TARGETS`: requested launch profile and economics, not proof of a deployed config.

The Devnet Blitz config `B8sk5nvDhN4hjMkiqeHijDuEVQX72dprzm2nQyqyuF84` and Titan config `FYvj6o93qChSM8QJxxyRZLQxCZMQmfb46w61faMTx1PC` remain historical test evidence only. On Mainnet, the partner-owned Blitz PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs` was finalized on 16 December 2026 at 19:46:56 UTC, and the Titan PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn` was finalized on 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT). Both actual setup debits were 0.0030382 SOL (0.0030282 rent + 0.0000100 network fee). Both receipts are recorded and repeat initialization is closed. `MAINNET_DBC_CONFIG` and `MAINNET_TITAN_DBC_CONFIG` stay empty intentionally; the Mainnet runtime discovers partner configs by exact fee-claimer/quote-mint filters and validates every candidate. `PARTNER_FEE_CLAIMER` is the required Mainnet public payer/fee-claimer address. Missing default addresses must not conceal a verified dynamically discovered account.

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

On complete Stage 1 success, the manual workflow publishes `public/launchpad/devnet-certifications.json` containing only public addresses, signatures and the successful test status. The dedicated `/devnet-evidence` page displays the mint, pool and lifecycle receipts with cluster-pinned Devnet explorer links and an explicit `DEVNET · TEST ONLY` disclosure; `/coins` remains focused on live discovered pools. The archive is not generated by failed or partial runs and is kept when a separate Mainnet config is later introduced.

The certification workflow preserves all remote branches. Branch cleanup is separate repository maintenance and is not a side effect of running Devnet tests.

## Implemented read paths

- `GET /api/pools`: discovers every verified Blitz/Titan PoolConfig and additional configs whose fee claimer is the WELP partner wallet and whose full fields match the Meteora SDK. It scans DBC VirtualPool accounts by config memcmp and published account size, then decodes reserves, Q64.64 spot price, mint supply, FDV, migration progress and fee accumulators. Each pool includes its verified tier, config address and actual on-chain partner fee claimer. Edge cache: `s-maxage=5, stale-while-revalidate=10`.
- `GET /api/pools/[mint]`: retrieves one pool, recent signatures, parsed transactions, vault token-balance deltas, one-minute OHLC candles, mint/freeze authority state, largest token accounts and accrued fee fields. The token detail view refreshes this endpoint every 15 seconds. Its two tier-specific `getProgramAccounts` searches run sequentially, parsed transaction reads are limited to two concurrent requests, and successful detail/candles responses use a 15-second shared edge cache with a 30-second stale-while-revalidate window to reduce Helius Free-tier request bursts. The dedicated `GET /api/pools/[mint]/candles` subroute delegates to the same sourced detail read, validates the mint, and returns its verified one-minute candles. Multiple candle intervals and TradingView Lightweight Charts are not part of the current interface.
- `POST /api/upload-metadata`: validates image metadata, creates a five-minute Pinata signed URL restricted to the image's declared byte count and MIME type, and pins the Metaplex JSON after the browser uploads the image directly to Pinata. A small multipart compatibility path is retained.
- SOL/USD reference prices are taken from public DEX Screener WSOL pairs (handling WSOL as either base or quote); token names, symbols and images use Helius DAS `getAssetBatch` for the actual pool mints.
- `GET /api/portfolio/[owner]`: reads wallet SOL and SPL/Token-2022 accounts, filtered against pools across all verified WELP configs.
- `GET /api/meteora-dbc/status` and `/api/meteora-dbc/pools`: compatibility routes now delegate to the canonical launchpad config/read APIs.

## Blitz and Titan tier profiles



The original product FDV specification is preserved: Blitz uses 18 SOL initial FDV to 35 SOL migration FDV; Titan uses 28 SOL initial FDV to 85 SOL migration FDV. The Meteora SDK derives separate quote-reserve thresholds: 14.617236932 SOL for Blitz and 30.995538807 SOL for Titan when DBC migration fee, token vesting and leftover supply are zero.



The SDK migration-supply shares are approximately 41.7635340942% for Blitz and 36.4653397730% for Titan. These differ by tier and must not be replaced by a universal 80/20 split. The balance is sold through the curve.



Both tiers use immutable PoolConfigs encoding supply and decimals. Blitz accepts creator-selected positive whole-token supply up to one billion; Titan is fixed at one billion. Meteora DBC supports base decimals 6, 7, 8 or 9; SOL/WSOL quote decimals remain 9. Every different supply/decimal/anti-sniper selection requires its own immutable creator config unless the same creator already owns an exact match. The creator flow simulates each config transaction and retrieves live rent and network-fee quotes before requesting wallet approval.



The latest dual-tier Devnet certification record is dated 14 December 2026 at 15:18:16 UTC and references successful workflow run `49319651337` on source commit `bcd8147643306463bab684cd64a8cde4bea2cd25`. Its Blitz and Titan lifecycle signatures are preserved in `public/launchpad/devnet-certifications.json`. The exact run source also confirms that `client.migration.migrateToDammV2` was called for both below-threshold pools, each builder returned a non-empty instruction list, and both temporary position-NFT keypairs were zeroed. Neither migration transaction was signed or submitted. The archive now records that builder-only result and the run reference; the original workflow did not persist instruction counts, so those are left unknown. The prior Titan-only workflow text below is historical and is not an outstanding task. Do not repeat the funded lifecycle just to refresh documentation.



The DAMM v2 fixed-fee setting uses `MigrationFeeOption.FixedBps100` (1.00%). DBC migration fee percentages remain zero. The successful Devnet E2E workflow passed the migration builder for both tiers without submitting either transaction. This does not prove migrated position/escrow accounts or a permanent LP lock; an actual graduated Devnet migration and independent position/escrow inspection remain open.

The subsequent live existing-pool check passed in workflow `50042653844` on 17 December 2026. Blitz had 0.007759872 SOL of 14.617236932 SOL reserve (5 bps) and Titan had 0.011933242 SOL of 30.995538807 SOL (3 bps). The Meteora SDK returned two instructions per builder, including one DBC migration instruction per tier. Both pools remained below threshold, so the check did not sign, simulate or submit a migration. The exact live readings and run reference are stored under `migrationChecks` in `public/launchpad/devnet-certifications.json` and displayed on `/devnet-evidence`.



Blitz and Titan are both finalized, partner-owned and dynamically verified on Mainnet; neither can be initialized again. Do not change `ACTIVE_CLUSTER`, add fixed Mainnet config addresses or enable Mainnet actions as part of Devnet certification.

## On-chain history and migration

Trade tape and candles are derived from parsed transactions by comparing the DBC base/quote vault token balances before and after a successful transaction. If no valid trades are found, the UI reports “Awaiting First Trade”. Total mint supply is shown as FDV; it must not be described as circulating market cap.

The DBC migrated flag is not proof of 100% permanent locking. DAMM v2 position/escrow accounts and lock parameters must be read and verified separately before displaying any locked-liquidity badge.

## Transaction release gate

`MAINNET_CREATOR_LAUNCHES_ENABLED` is true in the current source, and the first Mainnet creator launch plus atomic first-buy receipt is recorded for 18 December 2026. The API reports that receipt separately from the broader end-to-end certification flag: standalone buy/sell tests and broader wallet/device verification remain open. Mainnet DBC buys/sells are enabled for verified, non-graduated WELP pools. Mainnet creator DBC claims are enabled for the original creator of each verified, non-migrated pool; partner DBC trading-fee claims and pool-creation-fee claims are enabled for the configured WELP partner wallet across verified pools and require manual wallet approval. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md for the full evidence boundary.
- Public UI atomic first-buy on Devnet.
- Devnet DBC buy/sell swaps.
- Devnet creator/partner DBC fee claims for the on-chain creator/fee-claimer only.
- Public UI manual DAMM v2 migration.
- Portfolio quick-sell.

Historical Titan-only workflow description: this was the earlier certification design and is superseded by the operator-reported successful revised two-tier run. It is retained solely to explain the historical archive and must not be treated as a pending step or triggered again without a specific failing regression. The production application remains pinned to `ACTIVE_CLUSTER = 'mainnet-beta'`. Both shared partner-owned configs are finalized and discovered dynamically; Blitz and Titan setup are both closed. Both Mainnet partner PoolConfig constants intentionally remain empty because runtime discovery verifies fee-claimer-owned accounts rather than relying on fixed environment addresses.

## Operator scripts

- `npm run launchpad:devnet-keypair:init`: one-time local bootstrap. With GitHub CLI authenticated to the repository, it generates a Devnet-only Solana keypair in memory and sends its JSON byte array to `gh secret set DEVNET_TEST_KEYPAIR` via stdin. It refuses to overwrite an existing secret, does not write a keypair file, and prints only the public address.
- `npm run launchpad:init`: validates a public PoolConfig address. It does not create an account or use `PARTNER_PRIVATE_KEY`.
- `npm run launchpad:claim-scan`: prints on-chain partner/creator/protocol accrued fee totals. It submits no claim transaction.
- `npm run launchpad:migrate-check -- <base-mint>`: reads quote reserve and threshold. It submits no migration transaction.

The GitHub Actions runner cannot create its own repository secret using its default `GITHUB_TOKEN`. If `DEVNET_TEST_KEYPAIR` is absent, run the bootstrap command once from a machine with GitHub CLI authenticated and repository secret-write access. The workflow then reuses that same signer on every rerun. Never paste or print the secret value.
