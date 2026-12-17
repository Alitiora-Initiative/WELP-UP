# WELP funded Devnet DAMM v2 migration test

This is a manually triggered, one-tier-at-a-time Devnet execution test. It reuses the already initialized Blitz and Titan PoolConfigs and the already-created certified pools. It does not create a PoolConfig, create another DBC pool, sell, claim fees, change the active application cluster, or access Mainnet.

## Scope and guardrails

- The signing key is the existing GitHub Actions secret `DEVNET_TEST_KEYPAIR`; the workflow never prints or uploads the key.
- The signer must resolve to the certified Devnet address `GhCXCeZN1PyaEdCr7TJSrjy1UGds5PzHy94WzbHs3mxr`.
- Only one tier runs per workflow: Blitz or Titan.
- Buy input is limited by the explicit `max_buy_sol` value, with a 2 SOL maximum per transaction and a 20 SOL maximum per workflow run. The script keeps at least 0.5 SOL in the wallet for migration rent and network fees.
- Every buy is simulated, separately signed by the existing Devnet test signer, confirmed, and followed by a fresh DBC pool reserve read.
- DAMM v2 migration is not force-unlocked. It is attempted only when the actual DBC quote reserve reaches the immutable on-chain threshold.
- After migration, the script reads the resulting DAMM v2 pool and positions and records the permanent locked-liquidity fields.
- Successful public evidence is appended to `forcedMigrationTests` in `public/launchpad/devnet-certifications.json`. Partial or failed execution reports are uploaded as workflow artifacts.
- No Production deployment or Mainnet transaction is part of this workflow.

## Known existing thresholds

| Tier | Existing pool | Current archived reserve (17 Dec 2026) | Required reserve |
|---|---|---:|---:|
| Blitz | `CeaKsrWvQUbmrhLF7gNLGefGYxjSEy1sLMLN1vQaZciQ` | 0.007759872 SOL | 14.617236932 SOL |
| Titan | `33EyPDAS4Y56XEmRT1NtE2HNjedhDcJ7nkX7MfhX9te1` | 0.011933242 SOL | 30.995538807 SOL |

These archived reserve readings are historical and the workflow re-reads the live chain before spending. The 17.45 SOL displayed on the Devnet signer could be enough to approach/complete Blitz under the 16.5 SOL buy cap, but the real reserve increase and fees depend on live quotes. It cannot fund Titan's currently known reserve shortfall alone.

## Run from PowerShell or another terminal

Install and authenticate GitHub CLI first (`gh auth login`) if it is not already connected. Then run the following from any directory:

```powershell
gh auth status
gh workflow run devnet-funded-damm-migration.yml --repo Alitiora-Initiative/WELP-UP --ref main -f tier=blitz -f max_buy_sol=16.5 -f chunk_sol=1 -f confirm_devnet_execution=true
gh run list --repo Alitiora-Initiative/WELP-UP --workflow devnet-funded-damm-migration.yml --limit 1
```

The workflow output gives a run ID. Follow it with:

```powershell
gh run view RUN_ID --repo Alitiora-Initiative/WELP-UP --log
```

Replace `RUN_ID` with the number printed by `gh run list`. To run Titan, do not reuse the Blitz budget: first ensure the Devnet signer has enough additional test SOL to cover the live Titan reserve deficit, buy budget and the 0.5 SOL safety reserve. The workflow refuses to start buys when the selected budget does not fit the wallet's available balance.

A failed run may have confirmed some buys before stopping. Read its uploaded execution report and the latest on-chain reserve before starting a new capped run. Never assume a failed workflow means no Devnet transactions were confirmed.
