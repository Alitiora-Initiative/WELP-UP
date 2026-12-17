# WELP funded Devnet DAMM v2 migration test

This manually triggered workflow tests the real DBC-to-DAMM v2 graduation path on **Solana Devnet only**. It reuses the already initialized Devnet Blitz/Titan PoolConfigs and their existing test pools. It does not reinitialize a config, create another DBC pool, alter the active application cluster, or touch Mainnet.

## Why this test was required

The earlier Devnet lifecycle proved that Blitz and Titan could create pools, buy, sell and claim eligible creator/partner fees. A later check successfully built DAMM v2 migration instructions for both tiers, but both pools were below their quote-reserve thresholds and no migration was submitted. Builder output alone cannot prove graduation or permanent liquidity locking.

The funded test was therefore designed to let an existing pool reach its on-chain threshold through capped, simulated, wallet-authorized Devnet buys when necessary, submit the real migration only once eligible, then read the resulting DAMM v2 pool and position/lock accounts back from chain.

## Final Blitz result — 17 December 2026

- GitHub Actions [workflow run #4](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027) passed at **13:15 UTC (16:15 EAT)** for the existing **Blitz** test pool.
- Reserve at execution: **14.617236933 SOL**; required threshold: **14.617236932 SOL**.
- No additional buy was needed. The selected workflow cap was 0.25 SOL, but actual buy spend was **0 SOL** and no buy transaction signature was produced.
- The DAMM v2 migration was submitted and confirmed: [view transaction](https://solscan.io/tx/3WGp2HTAhGCPvGmDFsSuJXoUQvr26QmxPy2vWSneK6RoWmQWGZ4QDZGBs62FCGP8snc8G6FnA1h9hdh25uRueff8?cluster=devnet).
- Resulting DAMM v2 pool: `FLYnwzaCB6cJfxYQC33sbNKvQ35ddndXT59hBGKckZEz`; account existence and two positions were verified.
- Permanent-lock fields were observed for both position accounts. Total unlocked liquidity was 0 and vested liquidity was 0.
- The workflow wrote the result into `public/launchpad/devnet-certifications.json` under `forcedMigrationTests` and uploaded its execution report as a GitHub Actions artifact.

This completes the live **Blitz Devnet migration and position-lock read-back test**. It does not certify Titan migration or any Mainnet migration. The Devnet test position locks must not be advertised as Mainnet liquidity locks.

## Guardrails and workflow inputs

- Existing GitHub Actions secret: `DEVNET_TEST_KEYPAIR`. The workflow never prints or uploads the secret.
- The signer must resolve to the certified Devnet payer address: `GhCXCeZN1PyaEdCr7TJSrjy1UGds5PzHy94WzbHs3mxr`.
- Only one tier runs per dispatch: Blitz or Titan.
- Current default buy cap: **0.25 SOL per run**, in **0.05 SOL chunks**. Fees are additional. Each chunk is bounded by the workflow's 2 SOL per-transaction maximum and the workflow's 20 SOL hard maximum. Keep the 0.5 SOL wallet safety reserve.
- Every buy is simulated, sent through the existing Devnet test signer, confirmed, and followed by a fresh pool reserve read.
- Partial-fill fallback is used only when the exact-input quote/simulation shows terminal curve liquidity is insufficient. The script records actual accepted input, not the requested chunk.
- Migration is attempted only after the current on-chain reserve meets the immutable threshold. The workflow does not force an unlock.
- After migration, the script reads the resulting DAMM v2 pool/positions and records permanent-lock, unlocked and vested liquidity fields.
- No Production deployment or Mainnet transaction is part of this workflow.

## Existing test pools and thresholds

| Tier | Devnet pool | Migration quote-reserve threshold |
|---|---|---:|
| Blitz | `CeaKsrWvQUbmrhLF7gNLGefGYxjSEy1sLMLN1vQaZciQ` | 14.617236932 SOL |
| Titan | `33EyPDAS4Y56XEmRT1NtE2HNjedhDcJ7nkX7MfhX9te1` | 30.995538807 SOL |

The previous live read of Blitz and Titan reserves was a dated snapshot, not a current balance guarantee. Always inspect the latest on-chain reserve and the workflow report before another funded run. Titan's threshold is not satisfied by assuming that the Blitz run also migrated Titan.

## Manual dispatch

In GitHub, open the [funded Devnet migration workflow](https://github.com/Alitiora-Initiative/WELP-UP/actions/workflows/devnet-funded-damm-migration.yml), select `main`, choose one tier, review the buy cap/chunk and explicitly set `confirm_devnet_execution=true` before starting.

For command-line users with GitHub CLI:

```powershell
gh auth status
gh workflow run devnet-funded-damm-migration.yml --repo Alitiora-Initiative/WELP-UP --ref main -f tier=blitz -f max_buy_sol=0.25 -f chunk_sol=0.05 -f confirm_devnet_execution=true
gh run list --repo Alitiora-Initiative/WELP-UP --workflow devnet-funded-damm-migration.yml --limit 1
```

Inspect a run before deciding whether another run is needed:

```powershell
gh run view RUN_ID --repo Alitiora-Initiative/WELP-UP --log
```

A failed workflow can still have confirmed earlier buys. Always inspect its execution report and the live reserve before retrying. Never rerun only because a workflow failed, and never use this workflow for Mainnet.
