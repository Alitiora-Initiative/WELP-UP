# Mainnet configuration terminal (read-only stage)

**Status:** preparation only. This command does not sign or submit transactions and cannot create Mainnet accounts.

## Purpose

The terminal calculates the exact rent-exempt amount for the Meteora PoolConfig account size exposed by the pinned DBC SDK, obtains the fee quote for the SDK-built transaction message, and reads the payer's current Mainnet SOL balance.

The SDK configuration builder remains the single source of truth for both tiers. Do not manually change the curve, fees, migration threshold, quote mint, supply or decimals in this CLI.

## Commands

From the repository root in PowerShell:

```powershell
npm run launchpad:mainnet:status
npm run launchpad:mainnet:plan -- --tier blitz
npm run launchpad:mainnet:plan -- --tier titan
```

To plan with a separate payer wallet address:

```powershell
npm run launchpad:mainnet:plan -- --tier blitz --payer YOUR_PUBLIC_WALLET_ADDRESS
npm run launchpad:mainnet:plan -- --tier titan --payer YOUR_PUBLIC_WALLET_ADDRESS
```

The default payer is the configured partner fee-claimer address. Use `--payer` to estimate from another wallet. The payer is the wallet that covers rent and network fees; the configured partner fee-claimer is the destination for partner fees. They do not have to be the same address.

## Current tier profiles

| Profile | Initial FDV | Graduation FDV | Config supply | Base decimals | Quote reserve threshold |
|---|---:|---:|---:|---:|---:|
| Blitz | 18 SOL | 35 SOL | 1,000,000,000 | 6 | 14.617236932 SOL |
| Titan | 28 SOL | 85 SOL | 1,000,000,000 | 6 | 30.995538807 SOL |

Each different Blitz supply/decimal pair requires its own immutable config. Titan remains fixed at one billion tokens.

## Cost calculation

- PoolConfig size is read from the pinned Meteora SDK account client.
- Rent is fetched at runtime using Solana `getMinimumBalanceForRentExemption`.
- Transaction fee is fetched using `getFeeForMessage` for the exact built message, including its required signer count and compute-unit limit instruction.
- Priority fee is zero in this stage.
- The 0.01 SOL Meteora pool-creation fee is separate. It is not charged by PoolConfig initialization. Per actual pool: 0.009 SOL (90%) goes to the configured partner fee-claimer wallet and 0.001 SOL (10%) goes to Meteora.
- DBC trading fees are a different flow: 20% of gross trading fees goes to Meteora protocol, 40% to the partner fee-claimer and 40% to the token creator. This is encoded in the DBC config, not taken from the 0.01 SOL pool-creation fee.
- No USD conversion is used for approval. SOL lamports are the exact source of truth.

## Safety boundary

- `status` and `plan` are read-only.
- The CLI has no signing key loader, no sendTransaction call and no transaction submission path.
- The `init` command is intentionally unavailable in this stage.
- The Mainnet config constants remain empty and `ACTIVE_CLUSTER` remains Devnet.
- A later reviewed implementation must add local wallet signing, explicit per-tier confirmation, exact-message simulation, post-confirmation decoding, and duplicate detection before Mainnet execution is enabled.

Never paste a seed phrase or private key into PowerShell, a command argument, a repository secret or ChatGPT.
