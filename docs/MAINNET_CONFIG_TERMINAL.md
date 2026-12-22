# Mainnet configuration terminal and browser initializer

**Live initialization record (16 December 2026):** both shared partner-owned PoolConfigs are initialized and finalized on Solana Mainnet. Blitz account: `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`; transaction: `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`; confirmed 16 December 2026 at `19:46:56 UTC` (`22:46:56 EAT`). Titan account: `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`; transaction: `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`; confirmed 16 December 2026 at `21:12:35 UTC` (17 December 2026 at `00:12:35 EAT`). Each actual partner debit was `0.0030382 SOL` = `0.0030282 SOL` PoolConfig rent + `0.0000100 SOL` network fee. Admin must display both as initialized, with no repeat-creation action.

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

Blitz supply is custom-selected by the creator; it is not fixed at one billion. Titan supply remains fixed at one billion. Both tiers allow 6–9 base decimals. The creator also selects the anti-sniper duration (1–5 minutes), linear or exponential decay, and an ending-fee cap from 1% to 5%. Each distinct supply, decimal or anti-sniper selection is an immutable PoolConfig and requires a separate config account. SOL quote decimals remain 9.

The read-only planner accepts `--supply` for Blitz, `--decimals`, `--anti-sniper-duration`, `--anti-sniper-decay`, and `--anti-sniper-ending-fee`. For Titan, supply is always one billion.

**Ownership limit — partner config only:** the current admin Mainnet initializer uses the configured WELP partner wallet as payer, fee claimer and `leftoverReceiver`. The resulting Blitz or Titan PoolConfig is partner-owned. It is not a universal configuration for unrelated creator wallets.

The creator builder uses the connected creator as payer and `leftoverReceiver`, while the configured WELP partner wallet remains the fee claimer. The creator launch validator checks that the config's leftover receiver equals that creator and validates the exact supply, decimals, anti-sniper schedule, quote mint, migration settings and fee configuration. Therefore a partner-owned config whose leftover receiver is WELP cannot be reused by another creator under the current rules.

A creator-owned config may be reused for another pool only when the same creator wallet owns it and every immutable profile field matches exactly. A different creator wallet or different supply, decimal or anti-sniper selection requires a separate matching config. The creator pays that creator-specific config's rent and config-transaction network fee. The creator also pays the mint/vault account rent, the 0.01 SOL WELP launch fee per new pool and the pool-creation network fee. Those creator costs do not belong in the partner admin setup budget.

The creator flow is enabled for Mainnet signing and broadcast in source: it discovers existing creator-owned WELP PoolConfigs, re-reads candidates from Solana and reuses one only when every immutable field matches the connected creator and selected profile. Otherwise it builds the new creator PoolConfig transaction and then selects either a DBC pool-only transaction or the exact SDK pool-plus-optional-first-buy transaction based on the creator's input. The first-buy field is blank by default; there is no WELP-set product maximum. Each exact message is simulated, newly funded accounts are enumerated, current rent and `getFeeForMessage` values are retrieved, the debit is reconciled and the full quote appears before any wallet request. If a first buy is selected, the quote shows its SOL input, minimum token output, 5% maximum slippage and associated rent/network costs. The 0.01 SOL pool-creation fee and separate 0.01 SOL Metaplex metadata fee remain listed independently from rent and network fees. New PoolConfigs enable Meteora's minimum-fee exception for the optional initial bundled swap only. The first Mainnet creator-launch receipt from 18 December 2026 is preserved as historical evidence: that earlier WLP transaction used a 0.000123 SOL purchase, delivered 133.996229 WLP and debited 0.0262512 SOL net. It does not describe the current launch flow. A green build or READY deployment alone is not proof of those broader checks. The public pool directory discovers only verified WELP-fee-claimer configs and requires each pool's on-chain creator to equal that config's leftover receiver.

## Full cost breakdown

The full 5,000+ word financial and configuration report is maintained at [`WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md`](./WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md). It separates the WELP partner wallet's two tier-config initialization costs from each creator's own launch costs, explains the 90/10 allocation of the 0.01 SOL creator fee, and lists the live Mainnet quote and ownership checks required before approval. Use the report for the full cost model; use the planner and wallet approval screen for current transaction amounts.

## Cost calculation

- PoolConfig account size is read from the pinned Meteora SDK account client.
- Rent is fetched at runtime using Solana `getMinimumBalanceForRentExemption`; the exact rent is shown in lamports and SOL.
- Network transaction fee is fetched with `getFeeForMessage` for the exact built message, including required signers and the fixed compute-unit-limit instruction.
- For both Blitz and Titan, the confirmed historical receipt is the actual debit, not a forecast: each was 0.0030282 SOL rent + 0.0000100 SOL fee = 0.0030382 SOL total. Do not quote or charge either tier again.
- Priority fee is zero in this stage. The current strict RPC allowlist rejects extra priority-fee instructions.
- The 0.01 SOL Meteora pool-creation fee is separate from config rent and partner PoolConfig initialization. It is WELP's creator-paid launch fee and is charged once per new creator pool in the pool-creation transaction, not when the partner-owned Blitz or Titan configs are initialized. Of the same 0.01 SOL, 0.009 SOL (90%) accrues to WELP's partner pool-creation-fee claim balance and 0.001 SOL (10%) is allocated to Meteora. The partner share is claimed separately and must not be counted as an additional creator fee.
- Creator account rent and transaction fees are no longer represented by fixed UI estimates. The exact config message and selected pool-creation message are simulated separately. A blank first-buy amount creates no buyer ATA, wrapped-SOL account or DBC swap; a positive amount builds the SDK's exact optional bundled first-buy sequence and includes its capital, temporary account handling and minimum token output in the quote. Newly funded accounts are enumerated from simulated post-state, rent minima are quoted by account size and the payer's pre/post balance is reconciled with the network fee, 0.01 SOL WELP pool fee and 0.01 SOL Metaplex metadata protocol fee. The flow fails closed when the RPC omits required account states or the arithmetic does not reconcile.
- DBC trading fees are a different flow: 20% of gross trading fees goes to Meteora protocol, 40% to the partner fee-claimer and 40% to the token creator. Creator and partner trading-fee claims accrue during curve trading; they do not depend on graduation. After migration, DAMM v2 LP fees require a separate position/escrow claim flow.
- No USD or KES conversion is used for wallet approval. SOL lamports are the exact source of truth.

## Browser wallet approval and execution

1. Open the partner-only `/admin` page on the reviewed Production build.
2. Connect the Trust Wallet that owns the configured partner fee-claimer address on Solana Mainnet.
3. WELP checks the exact address and rejects any other connected wallet.
4. Both Blitz and Titan are already initialized: inspect their finalized account receipts and expense disclosures only. There are no create/prepare buttons and no wallet approval requests for partner setup.
5. Review the selected supply, decimals, anti-sniper schedule, rent, network fee, total debit and available balance in WELP.
6. Click the approval button. Trust Wallet displays the transaction; inspect it and confirm there.
7. WELP verifies the confirmed signature and reads the created PoolConfig back from Meteora.

The browser transaction relay must accept only the reviewed Meteora `create_config2` instruction plus the fixed compute-limit instruction. Swaps, claims, pool creation, migration, additional instructions and priority fees must be rejected.

## Controlled production release note (16 December 2026)

The live application is pinned to Solana Mainnet. The production release already includes the secure partner-only Mainnet RPC relay and blockhash-expiry recovery. Both Blitz and Titan receipts above are finalized. The current source adds immutable receipt displays, itemized actual expense records for each tier and exact partner-owned status reporting. Merge/CI success alone does not publish these UI changes. They require the protected manual Vercel Production workflow. After deployment, verify the production `releaseSha`, `/api/status`, `/api/meteora-dbc/status`, and the partner-filtered config discovery endpoint before asking for a Titan wallet approval.

`ACTIVE_CLUSTER` is `mainnet-beta`. The CLI remains read-only. Admin is read-only for shared partner initialization: both Blitz and Titan are finalized and must never be offered for a second initialization. Mainnet DBC buys/sells are enabled for verified, non-graduated WELP pools and original-creator DBC fee claims are enabled for verified, non-migrated pools. General partner claims remain restricted to the exact admin pilot. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md for the full evidence boundary.

Never paste a seed phrase or private key into PowerShell, a command argument, a repository secret or ChatGPT.
