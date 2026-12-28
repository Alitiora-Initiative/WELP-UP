# WELP UP — Solana Meteora DBC Launchpad

WELP UP is a non-custodial Solana launchpad built around **Meteora Dynamic Bonding Curve (DBC)**. Creators can launch tokens through wallet-approved creator-owned PoolConfigs and atomic pool-plus-first-buy transactions. Traders can buy and sell eligible verified, non-graduated WELP DBC pools with live quotes, simulation and wallet approval. Everyone can discover verified pools, inspect on-chain state and review eligible fee and wallet-holding information.

**Production domain:** https://welpup.fun  
**Repository:** https://github.com/Alitiora-Initiative/WELP-UP

> **Verified Production release — 28 December 2026:** protected workflow [#52281057006](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52281057006) completed successfully for SHA `905eae6aeee7324e8dc0a546cf3c24f8ef27f7a5`. Vercel deployment `dpl_FLXuVDPzkLtX8qrRZ4SUDkRJ1Cy5` is READY and serves `welpup.fun`. Live `/api/status` returned HTTP 200 with Mainnet feature-specific flags; `/api/pools` returned HTTP 200, `operational`, one verified pool, complete pagination/config discovery and no scan errors at the final check. An earlier Helius rate-limit response correctly failed closed and recovered on retry. **Current claim scopes:** original creator DBC claims enabled; WELP platform pool-creation-fee claims enabled for the configured platform wallet across verified pools (manual only); general partner DBC trading-fee claims remain pilot-only. See [current production verification](docs/CURRENT_PRODUCTION_STATUS_2026-12-28.md).

> **Pending fee-claim source update:** review branch `fix/mainnet-fee-claims-accounting` adds verified original-creator DBC claims, global WELP partner DBC trading-fee claims (only to the configured partner wallet across verified non-migrated pools), and WELP pool-creation-fee claims, with event-based receipt reconciliation and uncached post-claim refresh. This is **not live on `welpup.fun` yet**; the last verified Production release above still had partner trading fees restricted to the one-pool pilot. Merge and protected Production deployment are required before the website exposes the expanded scope.

> **Historical Production release verification — 17 December 2026, 08:36 UTC (11:36 EAT; creator-launch status superseded by the 18 December receipt below):** protected Production workflow #30 ([run 50011563798](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50011563798)) completed successfully against source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7`. Vercel deployment `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` reached READY and `welpup.fun` points to that exact release. Main CI run `50007332987` passed. Live `/api/status` at 09:11 UTC returns HTTP 200, Mainnet, the exact release SHA and two verified immutable shared partner configs. At the time of this 17 December snapshot, creator launches were enabled in code but not yet end-to-end verified on a real device; Mainnet DBC buys and sells are enabled for verified non-graduated pools; DBC fee claims and DAMM v2 migration remain disabled. Live `/api/pools` returns HTTP 200, an operational fully cursor-paginated feed with `scanErrors: []`, and zero discovered real pools; the UI shows an honest empty state. Direct Helius RPC is the only Helius integration; no webhook endpoint or Dashboard registration is required. This release includes the final text-only navigation hover correction, route-specific metadata and the accessible Trade search field. The served stylesheet was checked to confirm that only the navigation label receives the lime hover glow; the icon and row remain neutral.

## Latest Devnet graduation proof — 17 December 2026

The final funded Devnet migration workflow, [run #4](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027), completed successfully at **13:15 UTC (16:15 EAT)** for the existing **Blitz** test pool. The reserve already measured **14.617236933 SOL** against the **14.617236932 SOL** threshold, so no additional buy was needed: the workflow's maximum buy cap was 0.25 SOL, but the actual buy spend was **0 SOL**. The DBC-to-DAMM v2 migration was submitted and confirmed.

- DAMM v2 pool: `FLYnwzaCB6cJfxYQC33sbNKvQ35ddndXT59hBGKckZEz`.
- Two resulting positions were read back; permanent-lock fields were observed on both, with **0 unlocked** and **0 vested** liquidity.
- [Migration transaction](https://solscan.io/tx/3WGp2HTAhGCPvGmDFsSuJXoUQvr26QmxPy2vWSneK6RoWmQWGZ4QDZGBs62FCGP8snc8G6FnA1h9hdh25uRueff8?cluster=devnet).
- [Workflow execution report](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027).

This closes the **Blitz Devnet migration-and-position-readback test** only. Titan has not undergone this funded migration, and this result is not Mainnet proof. That paragraph is a historical Devnet report and predates the Mainnet creator-claim implementation now present in `main`. For the current role-specific claim scope and Mainnet migration gate, see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) and [docs/PRODUCTION_AUDIT_2026-12-20.md](docs/PRODUCTION_AUDIT_2026-12-20.md).
> **Current release:** WELP is pinned to Solana Mainnet. `/launch` supports creator-owned immutable PoolConfig creation or exact reuse, plus Meteora DBC pool creation with an atomic first buy. A positive initial-buy SOL amount remains required and is selected by the creator; it is bundled atomically with pool creation. The anti-sniper ending-fee range is 1%–5%. Each on-chain step is simulated, quoted and separately approved by the connected wallet. `/admin` displays the finalized, permanently locked Blitz and Titan receipts, including exact timestamps, transaction links and itemized actual expenses. Both shared partner PoolConfigs are finalized and closed to repeat partner setup; creator launches remain separately wallet-approved. A successful Trust Wallet Mainnet creator launch plus atomic first buy was confirmed on 18 December 2026 (signature [`2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE`](https://solscan.io/tx/2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE)); the wallet receipt records **+133.996229 WLP** received for mint `HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj` from source `FhVo3mq...2hmHLuM`. The current fee-claim review branch implements creator DBC fee claims for the original on-chain creator of every completely discovered, verified and non-migrated WELP pool; partner DBC trading-fee claims for the configured WELP partner wallet across the same verified, non-migrated pools; and separate manual platform pool-creation-fee claims for that configured wallet. Each claim requires complete discovery, fresh on-chain state, an exact SDK-built message, explicit wallet approval and a confirmed event/receipt. The expanded partner scope is pending merge and protected Production release. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md) for the full evidence boundary. Mainnet DBC buys and sells remain enabled for verified non-graduated pools. Always check the deployed `/api/status` release SHA before assuming a `main` feature is live on `welpup.fun`. The 18 December receipt is the successful real-device Mainnet creator-launch and atomic-first-buy proof; standalone follow-up buy and sell receipts remain a separate test.

> **Current shared partner configuration:** Blitz was finalized on Solana Mainnet on **16 December 2026 at 19:46:56 UTC (22:46:56 EAT)** at PoolConfig `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`, with transaction `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`. Titan was finalized on **16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT)** at PoolConfig `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`, with transaction `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`. Each initialization debited **0.0030382 SOL**: 0.0030282 SOL rent plus 0.0000100 SOL network fee. Both are permanently locked against repeat setup.

## Product scope

| Route | Purpose |
|---|---|
| `/` | Launchpad discovery: new pools, active curves approaching graduation and migrated pools. |
| `/coins` | Searchable on-chain pool directory with filters, sorting and a 24-card page view; every listing opens its own `/token/[mint]` detail page. |
| `/trade` | WELP-only mainnet buy/sell terminal; lists only verified WELP launches. Live quotes, simulation and wallet-approved signing are enabled for non-graduated DBC pools. |
| `/devnet-evidence` | Archived Blitz and Titan Devnet lifecycle receipts, kept separate from live token discovery. |
| `/token/[mint]` | Token details: on-chain DBC reserves, parsed swap chart, migration progress, holders, authorities and fee telemetry, plus separately labelled Jupiter, DEX Screener and GeckoTerminal market context. |
| `/launch` | Creator Studio: configure Blitz/Titan, pin public IPFS metadata, quote and approve the creator PoolConfig, then launch a Meteora DBC pool with an atomic first buy. |
| `/rewards` | Creator/partner DBC fee telemetry; creator claims for the original creator; partner DBC trading-fee claims for the configured WELP partner wallet; and separate pool-creation-fee claims for that wallet. DBC trading claims apply only to completely discovered, verified, non-migrated pools. Expanded partner scope is pending the protected release. |
| `/admin` | Read-only Blitz and Titan initialization receipts, transaction links and itemized costs. Both shared partner configurations are finalized; this page does not launch a token or enable swaps or claims. |
| `/portfolio` | Connected wallet SOL and token holdings matched against the configured WELP DBC pool set. |
| `/system-status` | Helius, PoolConfig, Pinata, SOL/USD and transaction-release status. |
| `/safety`, `/docs`, `/whitepaper` | Product boundaries, technical documentation and protocol disclosures. |

## Market-data aggregation

The token detail page keeps WELP's parsed Mainnet DBC swap chart as the on-chain source of truth and adds secondary read-only market context from Jupiter Price API v3, DEX Screener and GeckoTerminal. Provider prices/volume may refer to other pools and are never substituted for DBC reserves or execution quotes. DEX Screener is accessed through its official token-pairs API, not page scraping. GeckoTerminal candles are labelled with their external pool. Stryke is an optional future provider and is not queried until its exact Solana OHLCV contract is validated and a server-side key is configured. Details: [`docs/MARKET_DATA_AGGREGATION.md`](./docs/MARKET_DATA_AGGREGATION.md).

## Interface and accessibility

- Desktop navigation uses a collapsible left sidebar. At widths of 980px and below, it becomes an off-canvas drawer with a scrim.
- The mobile drawer is removed from keyboard interaction while closed, locks background scrolling while open, traps Tab focus inside the drawer, closes with Escape, and returns focus to its opener.
- Navigation hover is intentionally text-only: the label turns WELP orange with a restrained text glow; the brand mark and navigation icon remain neutral without a coloured tile or hover glow.
- The active route uses a low-contrast orange-tinted surface and a small state indicator rather than a full-bright brand block.
- Keyboard focus remains visibly outlined. Reduced-motion preferences must be respected by transitions and animated content.
- Public routes use specific page titles, accurate descriptions and canonical URLs; the Trade search control has a screen-reader accessible name and uses `type=search`.
- Search, filter and form inputs must have explicit accessible names or visible associated labels.
- Layouts must remain usable at 375px mobile width, 760px tablet width, and 1024–1366px laptop widths without horizontal page overflow.

## Architecture

- **Protocol:** Meteora's already-deployed Dynamic Bonding Curve program, with DAMM v2 graduation state read where available.
- **Wallet:** Solana Kit and Wallet Standard for injected/browser wallet discovery. On mobile, the wallet picker also offers official in-app-browser handoffs for Trust Wallet, Phantom and Solflare. The browser client selects the same cluster as `ACTIVE_CLUSTER`. The 500+ wallet WalletConnect-style aggregator is not yet connected; it requires a Reown AppKit project ID and a tested bridge into WELP's transaction-signing client. WELP never asks for a seed phrase or private key.
- **RPC:** server-side Helius JSON-RPC using the existing `HELIUS_RPC_URL` and/or `HELIUS_API_KEY` environment values. The public browser wallet client uses the public RPC for the active cluster; Helius credentials stay server-side.
- **Pool discovery:** live-verifies both shared partner configs from their finalized receipt addresses, then scans for additional creator-owned configs. Helius `getProgramAccountsV2` cursor pagination is followed until the RPC returns a null cursor; the application no longer stops at 250 pools. The `/coins` directory paginates visible cards locally and each mint has its own token detail route. This is still a stateless read model: very large traffic or tens of thousands of pools may justify a persistent indexed read cache.
- **Trading terminal:** `/trade` reuses the verified WELP pool feed. The staged interface separates pre-graduation Meteora DBC pools from graduated DAMM v2 pools. Mainnet DBC buys and sells are enabled with live quotes, simulation and wallet approval. DAMM v2 swaps and Jupiter fallback are not enabled until each path passes its own release gates.
- **Token details:** recent swaps are parsed from transactions and reconciled against pool-vault token-balance changes. Candles are derived only from parsed swaps; a pool with no trades shows an empty state.
- **Prices:** DBC spot price is decoded from the on-chain Q64.64 square-root price using integer arithmetic. USD reference values use a public DEX Screener WSOL pair. Missing or invalid prices remain unavailable.
- **Metadata:** the browser uploads an image directly to Pinata using a short-lived signed URL; the server pins the metadata JSON using `PINATA_JWT`.
- **Storage:** no application database is required for the current read model. Solana RPC is authoritative for pool, mint, reserve and fee state.

## Configuration

Copy `.env.example` to `.env.local` and configure the existing server-side secrets:

```dotenv
HELIUS_RPC_URL=
HELIUS_API_KEY=
PINATA_JWT=
```

Public cluster and DBC configuration lives in `src/config/launchpad.ts`:

The Stage 1 Devnet archive contains separate Blitz and Titan launch/trade/fee-claim lifecycle records. A later funded Blitz migration completed in workflow [#50061480027](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50061480027): the resulting DAMM v2 pool and both position accounts were read back, with zero unlocked and zero vested liquidity. Titan's corresponding funded Devnet migration remains untested. These are Devnet results only and do not prove Mainnet migration or LP-lock state.

The reported revised Blitz and Titan Devnet lifecycle tests used a 5% anti-sniper ending-fee cap and enabled Meteora's minimum-fee exception only for the bundled first buy in `createPoolWithFirstBuy`. The Creator Studio, shared Meteora config builder, server-side PoolConfig verifier and read-only Mainnet planner now enforce the same 1%–5% ending-fee range. The positive creator-selected first buy remains mandatory and is bundled atomically with pool creation; historical Devnet signatures and on-chain accounts are not rewritten. No additional Devnet lifecycle run is part of the remaining Mainnet work. The public JSON archive still shows the earlier 14 December receipts, so it must not be presented as the signature archive for the revised run until those newer receipts are published.

Do not add a wallet private key, seed phrase or Helius credential to browser-visible environment variables.

## Development

Requirements: Node.js 24+ and npm.



The original tier specification is preserved: **Blitz** uses 18 SOL initial FDV and 35 SOL migration FDV with creator-selected positive whole-token supply up to one billion; **Titan** uses 28 SOL initial FDV and 85 SOL migration FDV with fixed one-billion supply.



Meteora's `migration_quote_threshold` is a separate quote-reserve amount. The SDK `buildCurveWithMarketCap` derives **14.617236932 SOL** for Blitz and **30.995538807 SOL** for Titan. The migration-supply shares are approximately 41.7635% for Blitz and 36.4653% for Titan. These are calculated outputs, not values manually overwritten into the config.



Meteora DBC supports base-token decimals **6, 7, 8 or 9**; decimals 1–5 are rejected by the current program/SDK. SOL/WSOL quote decimals remain 9. Historical Devnet certification exercised the DBC config and pool lifecycle for the standard Blitz and Titan test profiles. The current source is pinned to Mainnet: `/admin` displays both finalized partner-owned Blitz/Titan receipts and does not offer another partner setup transaction. `/launch` creates or reuses an exact creator-owned immutable PoolConfig and launches a DBC pool with an atomic first buy after live quotes and explicit wallet approvals. Mainnet DBC buys and sells are enabled for verified non-graduated pools. The fee-claim review branch enables creator DBC claims for the original creator, partner DBC trading-fee claims for the configured WELP fee-claimer wallet across verified non-migrated pools, and separate pool-creation-fee claims for that platform wallet. This source change is pending merge and Production release. WELP DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. This is configuration, not proof of a migrated position. Meteora’s published standard WSOL keeper row lists an exact 10 SOL threshold; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that row does not establish automatic migration. Other conditional keeper rules are not verified for these pools. WELP manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md).



The builder derives the 20% to 100 bps fee schedule with Meteora `getFeeSchedulerParams`, then verifies the terminal whole-bps result with `calculateFeeSchedulerEndingBaseFeeBps`. The on-chain verifier compares the decoded fee fields to a fresh SDK build; it does not assume a reduction factor from documentation.

Shared economics: 0.01 SOL per-pool creation fee (0.009 SOL partner / 0.001 SOL Meteora), 99% opening anti-sniper DBC base fee with creator-selected 1–5 minute timestamp duration, linear/exponential decay, and 1%–5% ending-fee cap, QuoteToken fee collection, 20% Meteora protocol share of gross DBC trading fees and 40% each to partner/creator, FixedBps100 DAMM v2 migration fee option (1.00%), and intended 50/50 permanently locked partner/creator LP positions. The actual on-chain ending fee is derived from Meteora's fixed-point SDK scheduler and kept at or below the selected 1%–5% cap. Creator pool creation is bundled with a creator-selected initial buy using Meteora's minimum-fee first-swap exception; subsequent DBC trades follow the selected 99% decay schedule. The actual LP lock is not claimed until the DAMM v2 position/escrow state is decoded.



See [docs/LAUNCH_TIERS.md](docs/LAUNCH_TIERS.md) for SDK math, exact reserve thresholds and release gates. Mainnet creator-owned PoolConfig setup and atomic pool-plus-first-buy launch transactions are enabled with live quotes and explicit wallet approvals. Mainnet DBC buys and sells are enabled for verified non-graduated pools; this source branch supports creator DBC claims for the original creator, partner DBC trading-fee claims for the configured partner wallet across verified non-migrated pools, and separate pool-creation-fee claims for that wallet. Partner expansion is not live until the protected release. DBC PoolConfigs select DAMM v2; automatic keeper eligibility for WELP’s custom WSOL thresholds is unconfirmed, and WELP-managed manual migration submission / DAMM v2 position-fee claims remain disabled.

- `npm run launchpad:init` — inspect/prepare the configured Meteora DBC config through the documented operator flow.
- `npm run launchpad:devnet-e2e` — run the explicitly configured Devnet lifecycle certification.
- `npm run launchpad:claim-scan` — inspect DBC fee-claim readiness; it does not authorize a claim.
- `npm run launchpad:migrate-check` — inspect migration readiness; it does not submit a migration.

Read the relevant script and release requirements before running an operator command.

## Mainnet launch tiers

The Mainnet product has two separate launch profiles. Both shared partner-owned Blitz and Titan PoolConfigs are initialized and locked against repeat setup. Creator launches use separate creator-owned configs. Creator token/pool launches use `/launch` with live quotes and explicit wallet approvals:

| Tier | Intended graduation FDV | Supply target | Initial FDV target |
|---|---:|---|---:|
| Blitz | 35 SOL | Creator-selected positive supply, up to 1,000,000,000 tokens | 18 SOL |
| Titan | 85 SOL | Fixed 1,000,000,000 tokens | 28 SOL |

The public certification archive preserves a historical Stage 1 record for an older fixed-supply PoolConfig that used a **35 SOL DBC quote-reserve threshold**. That record is retained as historical evidence only; it is not a current Blitz or Titan PoolConfig and must not be reused. The current verified tier configs use **14.617236932 SOL** for Blitz and **30.995538807 SOL** for Titan. Both quote-reserve thresholds are separate from their FDV targets.

The one-billion-token, six-decimal Blitz and Titan test PoolConfigs have historical Devnet lifecycle evidence; those receipts remain separate from Mainnet. On Mainnet, both partner-owned accounts are finalized and have separate transaction receipts. Each setup debit was 0.0030382 SOL (0.0030282 rent + 0.0000100 network fee). The Admin page presents both as immutable completed records with expandable cost breakdowns and no repeat-setup buttons. Creator launches use separate creator-owned configs and must not be told that partner-paid initialization covers creator rent. See [docs/LAUNCH_TIERS.md](docs/LAUNCH_TIERS.md).

## Transaction boundary

DBC buy and sell transactions from `/trade` are enabled for verified, non-graduated pools with live quotes, simulation and wallet approval. Mainnet creator DBC trading-fee claims are enabled for the original creator of each verified, non-migrated WELP pool. WELP pool-creation-fee claims are separately enabled across verified WELP pools and can only be initiated manually by the configured WELP platform fee-claimer after review and wallet approval; the platform receives its 0.009 SOL share and Meteora receives 0.001 SOL. No automatic claim, background signing or off-chain fee custody is used. General WELP partner trading-fee claims are enabled in the reviewed source branch for the configured partner wallet across verified non-migrated pools; the prior Production release still had the exact single-pool admin pilot pending deployment. WELP-managed Mainnet DAMM v2 migration submission and integrated position-fee claims remain disabled. The on-chain DBC destination and 50/50 permanent-lock allocation are already configured; Meteora keeper eligibility for the custom WSOL thresholds remains unconfirmed, and actual Mainnet position/escrow locks must be verified after a migration occurs.

A displayed DBC migration flag is not proof that the resulting DAMM v2 position or escrow is permanently locked. Unknown account state must remain labelled unknown or unverified.

## Documentation

See [the 16 December 2026 product audit, WELP trading terminal plan, Flywheel design and budget](docs/PRODUCT_AUDIT_FLYWHEEL_TRADE_BUDGET_2026-12-16.md).

For the full **11,000+ word Blitz/Titan and creator launch cost breakdown**, see [WELP two-tier configuration and creator launch costs](docs/WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md). It separates WELP partner-owned config rent and network fees from creator-owned PoolConfig rent, mint/vault rent, the 0.01 SOL per-pool launch fee, and Mainnet quote/release requirements.

Start with [ROADMAP.md](ROADMAP.md), [LIMITS.md](LIMITS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/METEORA_DBC_INTEGRATION.md](docs/METEORA_DBC_INTEGRATION.md) and [docs/RELEASE_GATES.md](docs/RELEASE_GATES.md). The current production and Web3 audit is recorded in [docs/WEB3_SECURITY_AUDIT.md](docs/WEB3_SECURITY_AUDIT.md).

For creator acquisition, founding creator onboarding, outreach scripts, referral policy, revenue calculations and the prospect pipeline, see the [Growth and Commercial Operations documentation](docs/README.md#growth-and-commercial-operations).

WELP UP is an early-stage software interface for interacting with public blockchain data. Token launches and digital assets are high-risk. This repository is not an investment offer, independent security audit or guarantee of protocol outcomes.
# Audit and operator runbook

## Release boundaries

WELP separates live Mainnet DBC buys/sells and creator launches from fee claims and DAMM v2 migration. The current source implements creator claims for each verified pool's original on-chain creator, plus manual platform pool-creation-fee claims for the configured WELP partner wallet across verified pools. Both use live authority checks, quote-first simulation, the user's own wallet signature, exact transaction validation and confirmed receipt checks. General partner trading-fee claims are expanded in this source branch to the configured partner wallet across verified non-migrated WELP pools; the change remains pending Production release. The read-only checker at `scripts/mainnet-fee-claims-check.ts` still reports `claimsSubmitted: false` and never signs or broadcasts; it is readiness evidence, not a live claim. Confirm the exact Production release SHA and deployed `/api/status` flags before describing creator claims as live on the public domain.

## Architecture and trust boundaries

```mermaid
flowchart LR
  Browser[Wallet-controlled Next.js UI] --> API[Bounded Next.js API routes]
  API --> Meteora[Meteora DBC read and simulation]
  API --> Aggregators[Jupiter / DEX Screener / GeckoTerminal reference data]
  Browser --> Wallet[User wallet approval]
  Wallet --> Solana[Solana Mainnet]
```

External aggregator prices are labelled reference context; DBC reserves and parsed trades remain on-chain source data. API routes must verify WELP pool membership before querying market services. Wallet transactions are simulated and reviewed before explicit user signing.

## Fee claim checklist

- Confirm canonical Mainnet genesis hash and complete paginated pool feed.
- Fetch each live pool and PoolConfig from the configured DBC program; compare creator, fee claimer, and leftover receiver against immutable config values.
- Read current accrued fee metrics and refuse zero balances or migrated DBC trading-fee claims.
- Build via the pinned Meteora SDK and simulate; inspect account balance deltas and exact receiver effects.
- The current `main` source has a live quote-first Mainnet creator-claim transaction path. Keep independent review, CI and broader multi-wallet/device verification as release gates. WELP partner claims remain restricted; DBC creator claims stop at graduation. DAMM v2 LP position claims require separate position and escrow verification.

## Growth tools\n\nThe opt-in Telegram broadcaster is `scripts/telegram-growth/broadcaster.mjs`. Destinations live in `scripts/telegram-growth/channels.json` and must have `optIn: true`. Run `node scripts/telegram-growth/broadcaster.mjs --dry-run` to inspect recipients and copy. Live delivery requires `--live` and `TELEGRAM_BOT_TOKEN`; never add scraped users or unsolicited direct-message targets. `data/solana-telegram-communities.json` is an empty registry until sources and submission rules are researched and verified.

## Local checks

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `node scripts/telegram-growth/broadcaster.mjs --dry-run`. Anchor source/programs are not present in this checkout, so Anchor build/test is not applicable. Production deploys remain manual through the protected workflow; do not enable claims or migration from this preview/tooling work.
