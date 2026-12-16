# Mainnet configuration terminal and browser initializer

**Status:** the CLI status/plan commands are read-only. The separate browser admin flow can initialize the partner-owned Blitz or Titan PoolConfig after the reviewed production build is deployed.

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

The Mainnet RPC selection is fail-closed: set `MAINNET_RPC_URL` to an HTTPS Mainnet endpoint, or let the tool use the existing `HELIUS_API_KEY` to form the Helius Mainnet endpoint; without that key it falls back to Solana's public Mainnet endpoint. The CLI deliberately does not reuse a generic `HELIUS_RPC_URL`, because the regular application may have used it for Devnet. Before reading a balance or preparing a quote, the tool checks `getGenesisHash` against the official Mainnet genesis hash and stops if it does not match.

The payer is locked to the configured partner fee-claimer address: `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`. The local plan command does not accept an alternate payer. The same Trust Wallet must connect on Solana Mainnet and approve the browser transaction.

## Current tier profiles

| Profile | Initial FDV target | Graduation FDV target | Config supply | Base decimals | Quote-reserve threshold |
|---|---:|---:|---:|---:|---:|
| Blitz | 18 SOL | 35 SOL | Creator-selected: 1–1,000,000,000 whole tokens | 6, 7, 8 or 9 | 14.617236932 SOL |
| Titan | 28 SOL | 85 SOL | Fixed: 1,000,000,000 tokens | 6, 7, 8 or 9 | 30.995538807 SOL |

Blitz supply is custom-selected by the creator; it is not fixed at one billion. Titan supply remains fixed at one billion. Both tiers allow 6–9 base decimals. The creator also selects the anti-sniper duration (1–5 minutes), linear or exponential decay, and an ending-fee cap from 1% to 15%. Each distinct supply, decimal or anti-sniper selection is an immutable PoolConfig and requires a separate config account. SOL quote decimals remain 9.

The read-only planner accepts `--supply` for Blitz, `--decimals`, `--anti-sniper-duration`, `--anti-sniper-decay`, and `--anti-sniper-ending-fee`. For Titan, supply is always one billion.

**Ownership limit:** the current admin Mainnet initializer uses the configured WELP partner wallet as payer, fee claimer and `leftoverReceiver`. Its PoolConfig is partner-owned and is not a universal config for unrelated creator wallets. A different creator wallet needs its own PoolConfig. Mainnet creator launches remain disabled.

## Cost calculation

- PoolConfig size is read from the pinned Meteora SDK account client.
- Rent is fetched at runtime using Solana `getMinimumBalanceForRentExemption`.
- Transaction fee is fetched with `getFeeForMessage` for the exact built message, including required signers and the fixed compute-unit limit instruction.
- Priority fee is zero in this stage.
- The 0.01 SOL WELP creator-paid launch fee is separate. It is not charged by PoolConfig initialization. Each creator pays it in the pool-creation transaction; 0.009 SOL (90%) accrues to the configured WELP partner fee-claimer's separate claim balance and 0.001 SOL (10%) is allocated to Meteora.
- DBC trading fees are a different flow: 20% of gross trading fees goes to Meteora protocol, 40% to the partner fee-claimer and 40% to the token creator. Creator and partner trading-fee claims accrue during curve trading; they do not depend on graduation. After migration, DAMM v2 LP fees require a separate position/escrow claim flow.
- No USD conversion is used for approval. SOL lamports are the exact source of truth.

## Browser wallet approval and execution

1. Open the Rewards page on the reviewed production build.
2. Connect the Trust Wallet that owns the configured partner fee-claimer address on Solana Mainnet.
3. WELP checks the exact address and rejects any other connected wallet.
4. Choose Blitz or Titan separately. WELP checks for an existing matching PoolConfig, builds the Meteora SDK transaction, fetches live rent and message fees, checks balance and simulates the transaction.
5. Review the selected supply, decimals, anti-sniper schedule, rent, network fee, total debit and available balance in WELP.
6. Click the approval button. Trust Wallet displays the transaction; inspect it and confirm there.
7. WELP verifies the confirmed signature and reads the created PoolConfig back from Meteora.

The browser transaction relay must accept only the reviewed Meteora `create_config2` instruction plus the fixed compute-limit instruction. Swaps, claims, pool creation, migration, additional instructions and priority fees must be rejected.

## Current production deployment note (15 December 2026)

The GitHub `main` commit `c24fbeeaf08042a75913ee53c9ed603b3515919d` contains the same-origin `/api/mainnet-config/rpc` route required by the browser initializer. The Vercel Production deployment observed on `welpup.fun` was still on `a8d448928c213abc4d0b04f1c2ac12dc66fc1da3`; the provided production probe returned a 404 HTML page for the RPC route. Do not try to initialize Blitz or Titan against that old deployment. The deploy workflow was blocked by the Vercel Hobby daily deployment cap, not by the SOL wallet or the Helius credential.

`ACTIVE_CLUSTER` in current source is `mainnet-beta`. The CLI remains read-only; the partner-only browser initializer is the sole Mainnet transaction flow currently enabled. Mainnet token launch, pool creation, swaps, fee claims and migration submission remain disabled.

Never paste a seed phrase or private key into PowerShell, a command argument, a repository secret or ChatGPT.
