# Mainnet configuration terminal (read-only stage)

**Status:** preparation only. This command does not sign or submit transactions and cannot create Mainnet accounts.

## Purpose

The terminal calculates the exact rent-exempt amount for the Meteora PoolConfig account size exposed by the pinned DBC SDK, obtains the fee quote for the SDK-built transaction message, and reads the payer's current Mainnet SOL balance.

The SDK configuration builder remains the single source of truth for both tiers. Do not manually change the curve, fees, migration threshold, quote mint, supply or decimals in this CLI.

## Commands

From the repository root in PowerShell:

```powershell
npm run launchpad:mainnet:status
npm run launchpad:mainnet:plan -- --tier blitz --supply 500000000 --decimals 9 --anti-sniper-duration 300 --anti-sniper-decay linear --anti-sniper-ending-fee 3
npm run launchpad:mainnet:plan -- --tier titan --decimals 6
```

The Mainnet RPC selection is fail-closed: set `MAINNET_RPC_URL` to an HTTPS Mainnet endpoint, or let the tool use the existing `HELIUS_API_KEY` to form the Helius Mainnet endpoint; without that key it falls back to Solana's public Mainnet endpoint. `HELIUS_RPC_URL` is deliberately not reused because the regular app may use it for Devnet. Before reading a balance or preparing a quote, the tool checks `getGenesisHash` against the official Mainnet genesis hash and stops if it does not match. Solana documents `getGenesisHash` as the RPC method for identifying the connected cluster.

The payer is locked to the configured partner fee-claimer address: `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`. The local plan command does not accept an alternate payer. The same Trust Wallet must connect on Solana Mainnet and approve the transaction.

## Current tier profiles

| Profile | Initial FDV | Graduation FDV | Config supply | Base decimals | Quote reserve threshold |
|---|---:|---:|---:|---:|---:|
| Blitz | 18 SOL | 35 SOL | Creator-selected: 1–1,000,000,000 whole tokens | 6, 7, 8 or 9 | 14.617236932 SOL |
| Titan | 28 SOL | 85 SOL | Fixed: 1,000,000,000 tokens | 6, 7, 8 or 9 | 30.995538807 SOL |

Blitz supply is custom-selected by the creator; it is not fixed at one billion. Titan supply remains fixed at one billion. Both tiers allow 6–9 base decimals. The creator also selects the anti-sniper duration (1–5 minutes), linear or exponential decay, and an ending-fee cap from 1% to 15%. Each distinct supply, decimal, or anti-sniper selection is an immutable PoolConfig and requires a separate config account. SOL quote decimals remain 9.

The read-only planner accepts `--supply` for Blitz, `--decimals`, `--anti-sniper-duration`, `--anti-sniper-decay`, and `--anti-sniper-ending-fee`. For Titan, supply is always one billion. Example: `npm run launchpad:mainnet:plan -- --tier blitz --supply 500000000 --decimals 9 --anti-sniper-duration 300 --anti-sniper-decay linear --anti-sniper-ending-fee 3`.

**Ownership limit:** the current admin Mainnet initializer uses the configured WELP partner wallet as payer, fee claimer and `leftoverReceiver`. Its PoolConfig therefore belongs to that connected wallet and is not a universal config for unrelated creator wallets. A different creator wallet needs its own PoolConfig. Mainnet creator launches remain disabled in this stage.

## Cost calculation

- PoolConfig size is read from the pinned Meteora SDK account client.
- Rent is fetched at runtime using Solana `getMinimumBalanceForRentExemption`.
- Transaction fee is fetched using `getFeeForMessage` for the exact built message, including its required signer count and compute-unit limit instruction.
- Priority fee is zero in this stage.
- The 0.01 SOL Meteora pool-creation fee is separate. It is not charged by PoolConfig initialization. Per created pool: 0.009 SOL (90%) goes to the configured partner fee-claimer wallet and 0.001 SOL (10%) goes to Meteora.
- DBC trading fees are a different flow: 20% of gross trading fees goes to Meteora protocol, 40% to the partner fee-claimer and 40% to the token creator. Both creator and partner claims accrue during curve trading; neither depends on graduation. This is encoded in the DBC config, not taken from the 0.01 SOL pool-creation fee.
- No USD conversion is used for approval. SOL lamports are the exact source of truth.

## Wallet approval and execution

The PowerShell `status` and `plan` commands remain read-only. Actual initialization is a separate browser flow on the Rewards page:

1. Connect the Trust Wallet that owns the configured partner fee-claimer address on Solana Mainnet.
2. WELP checks the exact address and rejects any other connected wallet.
3. Choose Blitz or Titan separately. WELP checks for an existing matching PoolConfig, builds the Meteora SDK transaction, fetches live rent and message fees, and simulates it.
4. Review the rent, network fee, total debit and available balance in WELP.
5. Click the approval button. Trust Wallet displays the transaction; inspect it and confirm there.
6. WELP verifies the confirmed signature and reads the created PoolConfig back from Meteora.

The Mainnet wallet client is isolated from the rest of the application. `ACTIVE_CLUSTER` remains Devnet, the Mainnet PoolConfig constants stay empty until their addresses are reviewed and recorded, and no Mainnet token launches, trading, claims or migration controls are enabled by this initialization flow.

Each tier requires a separate wallet approval. Existing matching configs are detected before a new transaction is prepared. If a wallet request is rejected, no transaction is submitted. If the wallet returns a signature but final verification is incomplete, do not retry until the signature is inspected.

Never paste a seed phrase or private key into PowerShell, a command argument, a repository secret or ChatGPT.
