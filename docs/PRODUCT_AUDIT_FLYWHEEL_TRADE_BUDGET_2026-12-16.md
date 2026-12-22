# WELP-UP Full Product Audit, Trading Terminal Plan, Flywheel Design and Budget
 
> **Current update — 22 December 2026:** The older audit sections below are dated planning snapshots, not a statement of the present Creator Studio flow. The current feature branch adds a blank-by-default optional first-buy input: blank builds DBC pool creation without a swap; a positive creator-selected SOL amount builds the Meteora SDK's exact atomic pool-plus-first-buy transaction. WELP imposes no arbitrary product maximum or forced 0.005 SOL default. Wallet balance, Solana u64 and transaction constraints, SDK quote validity, pool liquidity, minimum token output and the 5% slippage bound remain real execution constraints. The first-swap minimum-fee exception applies only if the creator explicitly bundles that swap; subsequent buyers pay the timestamp-based anti-sniper schedule. The first Mainnet WLP receipt dated 18 December 2026 is preserved as historical actual spending: 0.000123 SOL purchase, 133.996229 WLP output, and 0.0262512 SOL net debit. It is not a forced future purchase.
>
> **Community LP funding research:** a pre-graduation supporter can buy on the WELP DBC curve and add quote reserve, but that is a trade and the supporter receives tokens. It is not a direct LP donation. After graduation, supporters can potentially provide both DAMM v2 pool assets for a separate position and permanently lock that position. The DAMM v2 SDK's convenience create-position-and-add-liquidity flow uses the same wallet as payer and position owner; its raw create-position instruction has a separate payer ("can be anyone"), while add-liquidity and permanent-lock still require the position owner. A project-owned donor LP flow therefore needs a project-controlled token treasury and project/multisig signing for add-liquidity and permanent lock, or a separate reviewed donor-owned position model. No Mainnet donation/LP deposit feature has been implemented or enabled; see docs/PROJECT_TODO.md and the new 22 December long-form audit.

---



**Prepared:** 17 December 2026 (follow-up)  
**Repository:** Alitiora-Initiative/WELP-UP  
**Release branch:** audit/mainnet-rpc-hardening-20261215  
**Existing review PR:** #101 — Audit: lock Mainnet RPC proxy to PoolConfig creation  
**Production domain:** https://welpup.fun  
**Deployment policy:** GitHub bundle and review first; no Git-triggered Vercel Preview or Production deployments. Production deployments require manual dispatch and explicit Vercel quota approval.

> **Follow-up status (17 December 2026):** This report's original assessment below is an earlier audit baseline. The Mainnet Blitz and Titan partner-owned PoolConfigs are both finalized, with separate immutable transaction receipts and itemized expenses. Creator-owned Mainnet PoolConfig setup and DBC pool creation with an optional first buy are enabled in source after live quotes, simulation, wallet approval and on-chain read-back; a successful real-device Mainnet creator launch has not yet been recorded. Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled. The Admin receipt and repeat-setup lock state is already merged and deployed. Production workflow #30 published source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7` as deployment `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD`. Use `docs/WEB3_SECURITY_AUDIT.md` for current release evidence and boundaries.

## Current follow-up status — 17 December 2026

This report preserves its original audit findings as historical context. The following Mainnet receipts supersede any earlier statement below that either shared partner config was absent or pending:

- **Blitz is initialized and finalized.** PoolConfig: `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs`. Signature: `CtZ7wTs4j1YBSMejihyrsATyvbchjxGXQ45RSRQjXWJYE8SrRZcr1CVb6eUNuc6GBcNSpRckL5Vbd6WJCHyhSsm`. Time: 16 December 2026 at 19:46:56 UTC (22:46:56 EAT). Actual debit: 0.0030382 SOL.
- The live partner-filtered config endpoint independently decodes the Blitz account and matches the 18 SOL initial FDV, 35 SOL graduation FDV, 14.617236932 SOL quote-reserve threshold, one-billion supply, six decimals and 99%/three-minute exponential fee schedule.
- **Titan is initialized and finalized.** PoolConfig: `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn`. Signature: `3VyQdTW4H7gfue3v9SzdiwuZDLi4iTcnfhXyNvB7GrBv2gGPobrLtc1mjwsbvJsYyw7g6JbkySe2Ww856QVEEs7E`. Time: 16 December 2026 at 21:12:35 UTC (17 December 2026 at 00:12:35 EAT). Actual debit: 0.0030382 SOL.
- The RPC confirmation fix now checks historical signature status and the finalized transaction after blockhash confirmation expiry. It does not treat an expired confirmation waiter as proof that a submitted transaction failed.
- The follow-up source closes both Blitz and Titan against repeat setup, displays both exact initialization times, and exposes each actual rent/network-fee breakdown to Admin visitors.
- Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled. Creator-owned configs remain distinct from partner-owned shared profiles.

## How to read this report

This is a product, source-code, architecture, transaction-boundary and budget review. It is not an independent penetration test, a formal audit of Meteora's deployed programs, a legal opinion, or a guarantee that a future trade will execute. It distinguishes verified repository facts from design recommendations and estimates. A number labelled “estimate” is not a live quote. A number labelled “on-chain quote required” must be fetched from Solana and the exact SDK-built transaction before a wallet approval.

For the authoritative, expanded two-tier accounting model, see [WELP Two-Tier Configuration and Creator Launch Cost Breakdown](WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md). That companion report exceeds 5,000 words and separates partner-owned Blitz/Titan setup, creator-owned PoolConfig rent, mint/vault rent, per-pool launch fees, network fees, optional liquidity and release blockers. The summary below is intentionally shorter; the detailed report controls where a distinction needs more explanation.

The repository inventory contains 147 tracked files at the audit baseline, across the application routes, components, API routes, shared libraries, scripts, tests, documentation, public assets and CI configuration. The review inspected the repository tree and the core application, transaction, RPC, wallet, Meteora, price, metadata, admin, portfolio, rewards, CI, deployment-policy, test and product-documentation paths most relevant to the requested change. It also checked the public production pages and live read endpoints. This is a substantial source review, but it should not be misrepresented as reading every line of every file or as a full external security audit. The test suite and production build are the repeatable evidence for the integrated change.

The central product decision is to build WELP as a **launchpad plus a WELP-only market and trade terminal**, not as a general-purpose aggregator competing with Jupiter across every Solana token. WELP should know which tokens it launched, understand their exact Meteora pool state, and route users through the appropriate trading venue for each stage of that pool's life.

## 1. Executive assessment

WELP already has a meaningful foundation. It is built around Meteora Dynamic Bonding Curve (DBC), not a WELP-written bonding-curve program. It has a verified pool-directory service, token detail routes, parsed trade history, candle construction, fee telemetry, wallet portfolio reads, a metadata upload workflow, Blitz and Titan configuration logic, Devnet lifecycle evidence, Mainnet configuration planning and a separate wallet-gated Mainnet PoolConfig initializer.

That foundation should be preserved. Replacing it with a generic swap widget would throw away some of the most valuable work: the ability to validate which pools actually belong to WELP, interpret the DBC state, show the anti-sniper period, calculate migration progress and distinguish an active curve from a graduated pool.

The creator-owned Mainnet launch path supports immutable creator PoolConfigs and both pool-only creation and optional atomic pool-plus-first-buy transactions with separate live quotes and wallet approvals. A successful real-device creator Mainnet end-to-end launch has not yet been recorded. Both shared partner-owned Blitz and Titan PoolConfigs are finalized; the fixed environment constants remain empty intentionally because runtime discovery validates partner-owned accounts dynamically. Mainnet swaps, DBC fee claims and DAMM v2 migration submission remain disabled. The trading page is still a staged interface, not a functioning exchange.

Historical release note (superseded by Production workflow #30): the earlier Admin signature-verifier and RPC send-policy issues were resolved in intervening merged source and exercised by the finalized Blitz and Titan transactions. The Admin receipt and repeat-setup lock state is now published on `welpup.fun`; do not initialize either shared config again. A READY deployment alone is not proof of creator-launch end-to-end reliability.

The new /trade route is designed to consume only the existing WELP pool directory. It can list active and graduated WELP pools when those are actually returned by the verified API. It provides search, Buy/Sell direction selection, an amount field, wallet state and venue status. It does not submit transactions, request a swap quote, or simulate a trade. The order panel remains explicitly disabled on Mainnet.

The long-term route design is:

1. Before graduation: use Meteora DBC quote and swap instructions.
2. After graduation: use a separately tested Meteora DAMM v2 integration, or a valid Jupiter route when the exact WELP mint is actually routable.
3. If no venue returns a valid route: show trading as unavailable. Never invent liquidity, quote output, price impact or sellability.

This is the lowest-risk way to provide a Jupiter-like user experience while retaining WELP's differentiated launchpad identity.

## 2. Product and repository inventory

The current project is a Next.js application using Solana Kit and Wallet Standard, Meteora's DBC SDK, the DAMM v2 SDK dependency, Helius RPC/DAS, Pinata metadata storage and a public SOL/USD reference source. The active source cluster is Mainnet. The code does not require an application database for the present read model; Solana accounts are the source of truth for token, pool, reserve, price and fee state.

The public user-facing route structure already covers most of the launchpad lifecycle:

- The home route is the launchpad discovery view.
- The coins route is the searchable directory.
- Pool stages separates new curves, pools approaching graduation and migrated pools.
- Token detail presents reserves, spot price, parsed trades, candles, token authorities, migration progress, holders and fee telemetry.
- The creator studio collects token metadata and uploads images and JSON to public IPFS through Pinata.
- Rewards reads creator, partner and protocol fee telemetry.
- Portfolio reads a connected wallet's SOL and WELP DBC token holdings.
- System status reports RPC, PoolConfig, metadata and release state.
- Admin is a separate, non-indexed partner administration route for Mainnet shared PoolConfig setup.
- Safety, documentation, whitepaper, terms and privacy routes describe the product boundaries.

The new trade route sits between coins and token detail. It does not replace either. Users can discover a token, open its detail page, inspect the chain state, then open the trading desk with that mint preselected. The preselected mint is not automatically trusted. The trade desk checks it against the current verified pool feed; if it is not in that feed, it is not selected for an order.

The main API routes are well aligned with this model. The pool directory discovers VirtualPool accounts associated with verified PoolConfig addresses. It decodes actual account data and applies the tier's configuration checks. The per-mint route validates the mint address, finds the corresponding WELP pool, reads its account and token mint, fetches recent transaction signatures, parses swap transactions and derives buy or sell direction from pool-vault balance changes. The candle endpoint derives OHLCV candles from those parsed trades. The portfolio route checks public wallet balances and matches mints to the discovered WELP set. The upload route enforces image limits and delegates metadata validation and pinning to server-side logic.

The directory and detail services correctly prefer unknown or unavailable to fabricated values. If a token has no parsed trade, it displays an empty chart state. If SOL/USD is unavailable, the value is not manufactured. If a mint or freeze authority cannot be decoded, the status remains unknown. If DAMM v2 position or escrow accounts have not been inspected, the interface does not claim the LP is permanently locked. These are valuable product behaviours and should remain release requirements.

There are limitations to acknowledge. The current detail route uses a bounded recent signature sample, not a full archival trade database. Candles derived from that sample represent the parsed recent window, not a complete lifetime price chart. The pool scan is bounded and may report truncation. A truncated list is not proof that a missing asset does not exist. RPC capacity and request rate affect data freshness. The token metadata supplied by creators is untrusted public content. The public IPFS upload process should not be used for private data.

The repository also keeps legacy features from the previous product out of the current launchpad. Old AI analysis, generic trading, vault, risk-console and unrelated program paths are absent from the reviewed product tree. This focus is beneficial: adding a trade desk should not reintroduce those retired backends or a dependency on a new database just to display live pool information.

## 3. Live website audit and current limitations

At the original audit snapshot (before the first partner PoolConfig transaction), the production homepage and public routes responded successfully, and the pool feed and DBC status endpoints returned a not-configured state for both Mainnet tiers. That is historical baseline evidence, not the present state: both Blitz and Titan have since been finalized on Mainnet. The older snapshot must not be used to request another partner setup transaction.

The critical interpretation is that the site is not currently a live Mainnet marketplace. It is a Mainnet read-only launchpad shell plus a limited partner administration path. The presence of a Buy and Sell panel on token pages does not mean that buys or sells can happen. Those controls were disabled in the source, and the existing transaction helper rejects Mainnet swap execution.

Both MAINNET_DBC_CONFIG and MAINNET_TITAN_DBC_CONFIG intentionally remain empty; they are discovery placeholders, not evidence that no config exists. Runtime discovery is expected to return both verified partner-owned PoolConfigs: Blitz and Titan. Runtime discovery scans DBC PoolConfigs scoped to the WELP partner fee-claimer and WSOL quote mint, validates decoded accounts against the SDK tier profile, and exposes verified configs to the pool directory. The directory then discovers pools by config address and requires the on-chain pool creator to match that config's leftover receiver. It does not trust arbitrary DBC configs or silently include historical Devnet tokens. A verified partner config is not itself a token or a live market; a separate pool and mint must exist.

The Mainnet release boundary is now split into distinct capabilities. Partner /admin initializes only the shared partner-owned Blitz/Titan configs; Blitz is already finalized and its setup action is closed. Creator-owned Mainnet config creation and token pool creation with an optional atomic first buy are enabled in source after live quotes, exact-message simulation and explicit wallet approval, but a successful real-device creator launch is not yet recorded. Mainnet swaps and DBC fee claims remain disabled, and DAMM v2 migration/LP-lock verification remains outstanding.

The production security follow-up has an important correction: GET /api/mainnet-config/rpc returns 405 with the expected matched route, which confirms that the POST-only route exists. It is not a POST policy test. The prior 404 result was from an older deployment and is superseded. The actual production blocker is not simply route existence; it is the need to get the strict instruction allowlist onto the Production SHA and verify it with same-origin POST calls.

The public pages should continue using plain status language. “Wallet connected” must not imply “wallet authorized a trade.” “PoolConfig initialized” must not imply “a token has been launched.” “Migration threshold reached” must not imply “LP is locked.” “Trade interface available” must not imply “a valid executable quote exists.” This separation protects both users and the credibility of WELP.

## 4. WELP trading terminal: Jupiter-like user experience

The interface should feel like a modern token market while remaining a WELP launchpad. The desktop version can use a three-part layout: a WELP market list, a central price/chart and recent-trades area, and a Buy/Sell order panel. On mobile, the layout should collapse into a vertically stacked market selector, compact asset summary, chart tabs and an order panel that remains readable on a 375-pixel device.

The market list should contain only pools verified by the WELP directory. Search may match token name, ticker, launch tier or mint address, but entering an arbitrary mint must not create an asset row. Each row should show the token identity, mint short form, current spot price if available, FDV reference if available, curve progress and whether the pool remains on DBC or has graduated to DAMM v2. If the market feed is unavailable, the screen should distinguish loading, rate-limited, provider-unavailable and empty states. It should not show fake market volume or a synthetic “trending” ranking.

The selected-asset panel should include the full mint address with copy support, pool address, config address, creator, current venue, current chain, reserve amounts, migration progress, anti-sniper fee status, last data update and an explorer link. It should display the token's metadata but clearly identify that creator-supplied names, logos and community links are untrusted. If the source does not supply an image, use an initial-based placeholder, not a random external image.

The Buy panel should let the user enter an amount in SOL. The Sell panel should let the user enter an amount in the token itself. Percentage shortcuts such as 25%, 50%, 75% and 100% should use an actual wallet balance only after the relevant token account has been read. They must not be enabled based on an estimated or stale balance. A connected wallet address and chain should be visible beside the order panel. The connected wallet must match the chain expected by the pool and the active deployment.

Before trading is released, the form will need a live quote and an explicit review card. The review card should list the input amount, expected output, minimum output after slippage, price impact, venue fee, DBC or DAMM fee, optional WELP fee if introduced later, Solana transaction fee, priority fee if applicable, token-account rent if an account must be created, quote expiry, selected venue and destination accounts. Users should be able to inspect the exact transaction in their wallet. A one-click “Buy” label is not sufficient explanation for an irreversible transaction.

There should be no fake limit orders, stop-loss, take-profit, recurring buys or automated trading in the first release. Those features introduce additional custody, keeper, oracle, monitoring and execution risks. First make a single exact-in buy and a single exact-in sell reliable. Then consider exact-out, limit orders or DCA only after there is real demand and a clear risk model.

The first WELP release should not have public arbitrary-token trading. Users should not be able to paste a random mint and use WELP as a general swap router. This limitation is deliberate. It preserves the integrity of WELP's launch identity and avoids the support burden of tokens whose program, transfer fees, freeze authority or liquidity state WELP has not validated.

## 5. Correct swap routing: DBC, DAMM v2 and Jupiter

Meteora DBC and DAMM v2 are not interchangeable venues. Before graduation, the pool is a DBC VirtualPool. The existing code already has a Devnet-gated execution helper that reads the pool and PoolConfig, checks that the pool matches the supplied config, rejects a migrated pool, derives the amount in raw units, obtains a swapQuote2 quote and creates a swap2 transaction. The code currently calls assertDevnetWallet and connects to a Devnet RPC. This is useful implementation work and test evidence, but it is not a Mainnet trading release.

For an active DBC curve, WELP should preserve the existing Meteora SDK quote path. The quote must use the live pool state, the verified config and the current slot or timestamp required by the activation schedule. It must calculate minimum output after the chosen slippage tolerance. It must verify the actual token decimals and quote mint, and it must not trust client-supplied pool or config values without re-reading them. The API may provide read-only convenience data, but the final transaction must be built or checked against current chain state immediately before approval.

Once a DBC pool graduates, DBC swap instructions are no longer the correct route. WELP needs a separate DAMM v2 swap adapter, with its own pool discovery, quote calculation, transaction construction, slippage controls, fee decoding, authority checks and tests. The repository already includes the DAMM v2 SDK dependency, but dependency presence is not proof of a working production swap integration. The current source still reports migration and LP lock as unverified. A migrated pool should not show an enabled sell control until the DAMM v2 path passes the same standard as DBC.

Jupiter Swap API v2 can be considered as a fallback routing layer for a migrated token when it returns a valid route. Its current documentation describes an Order and Execute flow for managed execution, and a Build flow for custom transaction construction. The API base is api.jup.ag/swap/v2. Keyless access is documented at a low request rate for prototyping, while production applications should register through the Jupiter developer portal for an API key and higher limits. WELP must check the current API rules and rate limits before a production integration.

Jupiter is not the primary DBC integration. A newly launched WELP token may not yet be supported by Jupiter's routing liquidity or market index. If a Jupiter request returns no route, WELP must not imply a trade can execute. It should use the direct certified venue path if available, or present an unavailable state. For a migrated DAMM v2 pool, direct DAMM v2 integration is more deterministic where the SDK can quote and execute. Jupiter can be an additional route choice, not an assumption.

The route decision should be a server-side or strongly constrained client policy derived from verified pool state: if pool.migrated is false, use Meteora DBC; if pool.migrated is true, query the approved DAMM v2 pool and optionally Jupiter; if the pool's state cannot be decoded or the mint/config relationship is unclear, block the order. Never silently switch venues after a quote expires. A user must know which venue they are approving.

There should also be venue-specific checks. DBC quotes must match the same pool account and PoolConfig verified by WELP. DAMM v2 quotes must match the migrated pool and correct token vaults. Jupiter quotes must return the correct input and output mint, amount, route and expiry; WELP must verify any fee or referral instruction it adds. Each venue can have its own slippage and fee characteristics. One general “swap succeeded” test is not enough.

## 6. Transaction safety requirements

The order execution layer should be split into an adapter per venue and a shared transaction review component. The interface should not call arbitrary RPC endpoints or pass an unchecked encoded transaction from a remote provider directly to a wallet. Every transaction needs a trusted source, allowed program set, expected accounts and instruction semantics.

At minimum, WELP should validate the active chain, mint and token program; pool address and owner; PoolConfig association; input and output mint; fee payer; wallet owner; amount in raw units; minimum output; slippage; account creation; transaction program IDs; writable and signer accounts; and blockhash freshness. For DBC, validate the pool state is not migrated. For DAMM v2, decode the migrated pool and ownership state. For Jupiter, verify the route and all transaction instructions against the chosen API contract.

The exact message should be simulated before the wallet prompts. The UI should show the result of simulation, not merely state that simulation was attempted. If simulation fails, the transaction must not be presented as ready. If the quote becomes stale or the blockhash expires, rebuild and re-simulate. If a wallet supports sign-and-send without sign-only, WELP must still reconcile the confirmed transaction with the original reviewed message. An uncertain submission must be inspected by signature before any retry.

Mainnet actions need a separate feature gate from Devnet actions. The existing helper is intentionally Devnet-only. Do not remove that guard and replace it with a generic cluster parameter in a single change. Instead, implement a Mainnet execution adapter with explicit allowlisted program IDs and transaction methods. Add tests that prove unrelated DBC instructions, arbitrary CPI, extra priority-fee instructions, wrong fee payer, incorrect mints, wrong config, wrong pool, wrong signer and unsafe send options are rejected.

The PR #101 strict RPC validator is a different, narrow path for config creation. It is intentionally not a swap relay. It should accept only one fixed compute-unit-limit instruction and one create_config2 instruction with exact reviewed accounts. It must reject swaps, claims, migrations, pool creation and any additional instruction. The route must require explicit safe send options and verify signatures. Do not broaden this validator just because the trade desk is being added. Trade submission should use the dedicated transaction path, not piggyback on the config initializer RPC route.

The current in-memory rate limiter is best-effort only. Separate serverless instances do not share that state. If public quote endpoints are added, rate limiting should be enforced through a durable shared service or platform firewall at the edge. Keep the primary security controls at transaction validation and program allowlisting, not at the assumption that a local memory counter prevents abuse.

## 7. Blitz and Titan configuration review

The current tier targets are:

- Blitz: initial FDV target 18 SOL, graduation FDV target 35 SOL, creator-selected positive whole-token supply up to one billion, supported base decimals 6–9, and SDK-derived quote-reserve threshold 14.617236932 SOL.
- Titan: initial FDV target 28 SOL, graduation FDV target 85 SOL, fixed one-billion supply, supported base decimals 6–9, and SDK-derived quote-reserve threshold 30.995538807 SOL.

The two quote-reserve thresholds add to 45.612775739 SOL. That combined number is not the price of creating two PoolConfigs. It is the amount of quote reserve associated with the current two migration thresholds. The reserve is accumulated through actual market activity and swaps, according to the deployed DBC mechanics. WELP does not need to deposit the whole threshold to initialize the config. A creator or market participants may supply quote SOL through buys over time. If WELP voluntarily decided to fund the whole reserve itself, that would be a separate high-risk liquidity or market-making capital decision, not a required protocol setup expense.

The FDV targets also are not deposits. An 18 SOL initial FDV does not mean WELP must send 18 SOL into the pool. A 35 SOL graduation FDV does not mean a 35 SOL cash payment is needed. FDV is the implied valuation based on token price and total supply. Quote reserve is a separate on-chain quantity. These concepts must remain distinct in the UI, docs, and budget.

The anti-sniper profile starts at 99%, with the creator choosing 1, 2, 3, 4 or 5 minutes, linear or exponential decay, and a terminal-fee cap from 1% to 5%. The exact ending fee is derived by the pinned Meteora SDK scheduler. Each distinct configuration is immutable. Different creator-selected Blitz supply, decimals or anti-sniper schedule may require a different PoolConfig. A partner-owned shared config is not automatically a universal config for arbitrary creator wallets.

The current gross trading-fee design documents 20% to Meteora protocol, 40% to the creator and 40% to the WELP partner. This is the gross split after the protocol's share and the configured creator/partner split. The 0.01 SOL pool-creation fee is separate: the documented split is 0.009 SOL to the partner and 0.001 SOL to Meteora. That fee is paid during pool creation, not during shared PoolConfig initialization. Do not add it to the config initialization rent quote.

The intended DAMM v2 migrated LP allocation is 50% partner-locked and 50% creator-locked, but the lock must remain unverified until the resulting position and escrow accounts are decoded and their actual unlock conditions confirmed. A config flag is not proof of a permanent lock. This must be resolved before WELP markets a migrated liquidity lock as a trust feature.

## 8. Flywheel explained as a business system

A flywheel is a self-reinforcing business loop. It is not automatically a blockchain program, a token, a staking pool or an investment return. A flywheel works when one useful outcome reliably increases the probability or value of the next useful outcome.

A WELP flywheel could work like this:

1. A creator uses WELP to prepare and launch a coin.
2. The coin appears in a verified WELP market page with real data and clear launch settings.
3. Buyers discover the coin, inspect the token and choose whether to trade.
4. Real trading activity produces on-chain fee accrual through Meteora's DBC mechanics.
5. WELP's configured partner share becomes revenue when the partner wallet claims it.
6. A transparent treasury budget directs a chosen portion of WELP's realised revenue toward creator support, product improvements, market education, community campaigns and operating reserves.
7. Better tools and successful creator experiences make WELP more attractive to future creators and traders.
8. The cycle can repeat if the product creates genuine utility and users return voluntarily.

This is not guaranteed. If launches are poor, buyers do not trade, prices fall, fees are low or the product loses trust, the loop slows or stops. A flywheel diagram is not evidence of product-market fit. Revenue forecasts should be based on actual fee receipts and observed user retention, not hypothetical volume multiplied by a percentage.

For WELP, the flywheel should be operational before it is on-chain. Start with a ledger that records partner fees claimed, amounts received, amounts allocated, recipient wallets, reasons, transaction signatures and remaining reserve. Publish a simple monthly report. Use a separate treasury wallet with appropriate signing controls. Do not automatically distribute expected fees that have not yet been claimed. Do not promise creators a guaranteed grant or buyers a yield. Treat partner revenue as business revenue, not as a guaranteed user return.

A possible future allocation model might reserve funds for product engineering, creator growth, safety/security work and an operating buffer. The actual percentages should be chosen only after there is real revenue and a budget. For example, one could evaluate a 35/30/20/15 split between creator growth, product and security work, operations and reserve, but that is only an illustration for planning discussion. It is not a recommendation to hard-code those ratios now. The first requirement is to define what counts as realised partner revenue, what costs are deducted first, who approves distributions, and how the allocation is reported.

A flywheel should measure both activity and quality. Useful metrics include number of creator profiles completed, metadata publication success rate, number of verified launches, unique active traders, repeat trader rate, buy/sell transaction success rate, quote failure rate, slippage distribution, liquidity retention, number of tokens that graduate, fees actually claimed, partner net revenue after expenses, wallet support incidents, suspicious token incidents, and creator return rate. Total volume alone is not enough. A market with large one-off volume but no repeat users or high complaint rates is not a healthy flywheel.

The first version should not require a WELP token, staking, revenue sharing with token holders, automated rewards or a points system. Those features add legal and regulatory complexity, user expectations and potential abuse. A transparent creator-support programme and product reinvestment process can operate without issuing a new token or promising passive income.

## 9. What a Flywheel smart contract would actually do

A Flywheel smart contract would be an optional on-chain treasury and allocation programme. It could receive SOL or approved tokens after WELP has claimed partner revenue, account for balances by category, restrict who can change allocations, enforce that all split percentages add to 10,000 basis points, and emit events when a distribution happens. It could hold an immutable or timelocked distribution policy and send amounts only to approved recipient accounts.

A small first design should have only a few responsibilities:

- A program configuration account holding the program authority, pause state, allocation basis points and approved recipient public keys.
- A treasury PDA or approved vault account holding only WELP-owned revenue.
- A deposit instruction that records a treasury deposit and its source.
- A distribution instruction that calculates the exact split with integer basis points and rejects rounding overflow or underflow.
- A pause instruction that stops outgoing transfers if a key is compromised or an accounting error is found.
- An update process protected by multisig or a carefully designed authority policy, with a timelock for material changes.
- Events for deposits, configuration changes, distributions and emergency pauses.

This is not a contract that should hold users' trade funds. It should not have the ability to take a trader's token balances. It should not promise to return a yield. It should not be a generic upgradeable wallet with one admin key and unrestricted withdrawals. Its only purpose should be managing revenue that belongs to WELP and that WELP has deliberately transferred into the treasury.

There is an important integration detail in the current WELP configuration. The Meteora DBC PoolConfig records a partner fee-claimer address. The current address is a normal wallet controlled by the WELP partner. The partner fee is not automatically sent into a newly created program vault simply because a Flywheel program is deployed. The partner must claim its accrued fee through the permitted fee-claim path and then transfer the proceeds into the Flywheel treasury. Alternatively, future PoolConfigs could be designed with a program-controlled PDA as the partner fee claimer, but that would require carefully designing the program to sign for the PDA, and it would not retroactively change the partner address encoded into existing immutable configurations.

Do not assume an external smart contract can claim existing fees for a normal Trust Wallet address. A program PDA cannot sign as a human's wallet. If the config says the Trust wallet is the fee claimer, the authorised wallet must participate. A simple first phase can therefore use manual claims into a separate treasury wallet and a ledger. A later phase can direct new configs to a program PDA after an independent review of that authority design.

The contract also needs emergency and governance controls. The treasury should have a defined owner or multisig. Distribution destinations should be constrained. A single compromised key should not be able to replace every recipient and drain the full treasury without delay or independent approval. The program should prevent duplicate accounting, replayed instructions and unexpected tokens. It should define how unsolicited deposits are handled. It should handle account closure and rent recovery safely. It should have a tested upgrade-authority policy and a documented recovery path.

A Flywheel program should be written only after the business allocation policy is stable. If WELP changes how it distributes money every month, hard-coding the split into a program may make operations harder. One approach is to let the program enforce upper limits and approved destinations, while a multisig-approved config controls the current allocations. Another is to make the split immutable and upgrade only through a timelock. Those choices have trade-offs. They should be included in the audit scope rather than improvised after deployment.

## 10. Flywheel contract development and audit budget

A separate on-chain program is not free just because Solana transactions are inexpensive. The significant cost is design, testing, engineering review, independent security audit, fix review, deployment preparation and ongoing key management. The program deployment rent itself must be calculated from the actual compiled binary and account sizes. It cannot be priced accurately from a line count or an arbitrary SOL estimate.

For budgeting, a simple single-program revenue vault with fixed recipients and a small set of instructions might require roughly 3–6 weeks of specialist implementation and hardening. As an illustrative contractor budget, not a vendor quotation, engineering might be US$3,000–8,000 depending on scope, developer quality, test coverage, review cycles and whether the work includes operational tooling.

A published third-party audit-cost benchmark in 2026 estimated a small roughly 500-line Solana program audit at about US$5,500–10,000. It estimated larger staking and DeFi programs substantially higher. This is not a fixed market price or a quote for WELP. Audit scope, code complexity, test quality, auditor reputation, schedule and remediation review all matter. A Flywheel that includes staking, token emissions, user rewards or multiple programs would be more complex and could be much more expensive.

A planning range for a simple but independently audited Flywheel is therefore:

- Specialist implementation: US$3,000–8,000.
- Independent audit: US$5,500–10,000.
- Integration, adversarial tests and fix review contingency: US$500–2,000.
- Legal, accounting and treasury-policy review: US$500–2,000.
- Program deployment rent and program-owned account rent: measured from the compiled artifact and RPC at release time; not included as a fabricated flat fee.

That yields an illustrative pre-deployment project range of about US$9,500–22,000, before the program's actual rent and any recurring support. At the 16 December 2026 reference conversion used in this report, 1 USD is approximately KSh130.34, giving approximately KSh1.24 million–2.87 million. The conversion is only a budget reference; banks and payment providers apply their own spreads and fees.

This is why I recommend not creating the Flywheel smart contract at the current stage. The value of the program is low when WELP has not yet launched its Mainnet configs, enabled trades, verified graduated pools or demonstrated recurring partner fee revenue. First use a simple treasury process. A contract can be justified later when manual allocations become frequent, there are several recipients, accounting must be publicly verifiable, and the fee volume is high enough to justify audit costs.

A staking or reward-emission system is not part of this budget. If WELP later wants to distribute tokens, stake user assets or allocate revenue to token holders, it becomes a different product with a larger risk, audit and legal budget. Do not bundle those decisions into the first treasury vault.

## 11. Two-tier setup and creator launch costs: separate ledgers

WELP's own partner setup and a creator's token launch are different transactions funded by different wallets.

### 11.1 WELP partner-owned Blitz and Titan configurations

The partner admin initializer used the configured WELP partner wallet as payer, fee claimer and leftover receiver. **Blitz** finalized at `HNbn71h1dSbhC4Xuv9cvUDezb9BxDeFY2wo6D2euJvFs` at 19:46:56 UTC on 16 December 2026; **Titan** finalized at `4FHAXx1HECeH8faXqPtnnbiv7mxnyUrBELyhF8ZaFsdn` at 21:12:35 UTC on 16 December 2026. Each actual debit was 0.0030382 SOL (0.0030282 rent + 0.0000100 network fee). Combined partner setup paid: 0.0060764 SOL. Neither tier may be charged or initialized again.

The Mainnet planner exposes rentLamports/rentSol and transactionFeeLamports/transactionFeeSol separately, as well as total debit, balance and funding gap. The historical total should not be divided into guessed rent and fee components: the old report did not preserve those individual values. Do not invent the split.

WELP's partner setup does not include a creator's 0.01 SOL pool-creation fee, creator-specific PoolConfig rent, mint/vault rent or first-buy capital. Those are creator-side expenses and are not paid by the partner admin initializer.

### 11.2 Creator-funded costs

The creator path uses the creator as payer and leftover receiver, while the WELP wallet remains the fee claimer. The current creator UI displays approximately 0.008185 SOL for creator PoolConfig rent and approximately 0.015004 SOL for combined mint/vault rent. These are illustrative values, not live Mainnet quotes. The creator also pays the fixed 0.01 SOL WELP launch fee when creating each pool. The previous displayed subtotal of 0.033189 SOL represented rent estimates plus the 0.01 SOL pool fee before network fees and excluded first-buy capital. The updated creator screen adds a configurable atomic first buy (default 0.005 SOL), making the illustrative subtotal 0.038189 SOL before network fees if that default is used; this remains an estimate, not a live Mainnet quote.

The 0.01 SOL launch fee splits into 0.009 SOL allocated to WELP's partner fee-claimer claim balance and 0.001 SOL allocated to Meteora. The creator pays 0.01 SOL once; do not add the 0.009 and 0.001 again. The partner share accrues and must be claimed separately. It is not an instant wallet transfer or WELP's config setup expense.

If one creator launches both a new Blitz and a new Titan pool, using two new creator-specific configs, the current illustrative subtotal is 0.066378 SOL before network fees. That example is separate from WELP's confirmed 0.0030382 SOL Blitz expense and Titan's future live partner quote. Different creators cannot reuse each other's creator-owned config. The same creator may only reuse an existing config after all owner and immutable profile fields have been verified; if it is reused, no second config rent should be charged for that reuse.

### 11.3 Ownership is a launch blocker, not just copy

The partner-owned admin PoolConfig has WELP as leftover receiver. The creator config builder sets the creator as leftover receiver and the validation code rejects a config whose leftover receiver is another wallet. Therefore partner-owned tier defaults are not automatically universal creator configs. The public creator flow must identify the creator-owned profile, explain who pays, show the payer/fee-claimer/leftover-receiver addresses, and provide a matching-config reuse check. The verified public pool directory must also be proven to recognise creator-specific configs safely before Mainnet launch is enabled.

### 11.4 Reserve and valuation figures are not setup expenses

Blitz's 14.617236932 SOL and Titan's 30.995538807 SOL are quote-reserve thresholds. They add to 45.612775739 SOL, but this is not required WELP configuration rent, creator launch fee or a mandatory deposit. The 18, 35, 28 and 85 SOL figures are FDV targets, not amounts to send to a wallet. WELP funding all reserve thresholds would be an optional market-capital decision carrying price and liquidity risk.

The detailed line-by-line budgets, examples, fee classifications, re-use rules, quote requirements and approval checklists are in [the companion cost breakdown](WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md).

## 12. Operating services and monthly costs

WELP currently has server-side Helius and Pinata credentials detected in Production. That does not reveal which subscription plan is active or how much quota is left. Do not claim those services are free or paid without reading the account billing dashboard. Use the following published plan prices only as planning references.

Helius lists a Free plan at US$0 per month with 1 million credits and a 10 requests-per-second limit. Its Developer plan is listed at US$49 per month with 10 million credits and 50 requests per second. The Business plan is listed at US$499 per month with 100 million credits and 200 requests per second. A launchpad with low early usage should measure its traffic and try to remain within the free plan if reliability is adequate. When traffic or RPC limits cause repeated failures, upgrade based on actual consumption rather than paying for a high tier before it is required.

Pinata's current pricing page lists a Free plan at US$0 per month with 1 GB storage, 500 files, 10 GB bandwidth and 10,000 requests. The Picnic plan is listed at US$20 per month, with larger storage and usage allowances. WELP should begin with the existing plan and monitor image bandwidth, number of uploads and metadata requests. Public IPFS content should not be treated as private storage. User uploads need type, size and metadata validation, and WELP should continue keeping the Pinata JWT server-side.

Reown's current Starter option is listed at US$0, with up to 2.5 million RPC calls and up to 500 monthly active users for its embedded-wallet or SIWX usage categories. WELP does not currently use Reown to provide its 500-plus wallet aggregation. The existing Wallet Standard implementation should be tested first. If WELP adds Reown AppKit later for a unified multi-wallet modal, evaluate the current plan's exact Solana support, chain support, usage limits and project-ID setup. Do not add a paid plan simply because the product wants a polished wallet picker.

Jupiter's Swap API v2 documentation describes a keyless mode with a low request limit for prototyping and a production portal API key for higher limits and analytics. WELP should request a production key only when the Jupiter fallback has been integrated and tested. It should not send every DBC trade to Jupiter. Early WELP trades should use Meteora DBC directly; Jupiter is a route fallback for eligible migrated or externally routed pools.

The current Vercel project is on a Hobby setup and the recent deployment limit caused real release friction. This report does not recommend upgrading Vercel to work around the limit. The repository now uses a Git ignore-build rule that skips every Git-triggered Preview and Production build. GitHub Actions still runs tests and Next.js build. A later manual deployment is a deliberate, separate action after the bundle is reviewed. This avoids filling the deployment quota during routine commits and prevents a Git merge from silently becoming a deployment approval.

For a minimal operating model, a reasonable planning assumption is US$0 per month while current free plans stay within their limits, with a possible US$49 monthly Helius upgrade and/or a US$20 Pinata upgrade when actual traffic demands them. The combined example is US$69 per month, around KSh8,993 at the reference exchange rate. This is not a prediction that WELP must spend US$69. It is a reserve scenario. Reown can remain on a free plan if used within its Starter limits. Jupiter keyless or portal access should be tested within the current usage policy before a paid or higher-limit service is budgeted.

## 13. Budget scenarios

### Scenario A — Minimal protocol setup, no custom Flywheel contract

This is the recommended starting point. It assumes the current application and domain remain in place, Helius and Pinata credentials are already configured, GitHub Actions passes, WELP uses the existing Meteora programs, no new custom Rust program is written, no paid wallet aggregation plan is purchased, and all transaction quotes are fetched live.

Blitz and Titan have each cost 0.0030382 SOL and require no further setup payment. The combined partner setup total is 0.0060764 SOL. The platform setup budget excludes creator PoolConfig rent, mint/vault rent, the creator-paid 0.01 SOL launch fee and any first-buy capital. Each creator pays those amounts for their own launch. The 0.01 SOL fee allocates 0.009 SOL to WELP's partner claim balance and 0.001 SOL to Meteora; the split must not be counted again as additional creator spend or WELP setup expense.

This scenario does not include liquidity capital. It does not include paid developer labour if the owner continues to build the product with the current repository workflow. It does not include a professional independent audit. It does not include paid RPC/metadata upgrades unless usage requires them. It does not include a Flywheel program.

### Scenario B — Complete trading integration, no Flywheel contract

This scenario assumes WELP wants real Mainnet trading for both curve and migrated pools. The main work is not a new DEX program. It is integration, UI, transaction review, account validation, wallet handling, testing and deployment governance.

Expected work packages include DBC Mainnet quote and swap certification; DAMM v2 pool discovery and swap integration; optional Jupiter v2 fallback; quote endpoint and caching; token-account and wallet-balance handling; slippage and price-impact presentation; transaction simulation and post-confirmation reconciliation; wallet mobile handoff tests; rate limiting; monitoring; error recovery; and documentation.

A planning estimate for engineering effort is roughly 3–6 weeks for a capable engineer or small team if the existing code is usable and requirements remain stable. This is a delivery-time estimate, not a guarantee. A paid contractor budget could vary widely with hourly rates, test requirements and external review. WELP should seek scoped bids against a frozen branch and compare milestones, deliverables, support and test evidence rather than choose the cheapest line-item price.

Independent review of the transaction paths should be budgeted separately from a Flywheel smart contract audit. It is possible to commission a focused integration review before launch, then a broader review after all paths are complete. Do not claim a smart-contract audit of Meteora merely because WELP integrates Meteora's SDK.

### Scenario C — Flywheel contract added later

This includes Scenario B plus a separate treasury contract. The rough planning range is US$9,500–22,000 for implementation, independent audit, fix review, integration and policy review, plus measured program deployment rent. At KSh130.34 per US dollar, this is approximately KSh1.24 million–2.87 million. The range is illustrative; an actual competitive quote is required. A program with staking, emissions, reward claims or token incentives would likely cost more.

The contract's value should be demonstrated first. A simple ledger and multisig-controlled treasury may serve WELP for a long time. An on-chain allocation program makes sense once distribution volume, recipient count, transparency needs and operational errors justify its audit cost.

### Scenario D — Treasury supplies all migration reserves

This is a separate capital scenario, not a required setup expense. If WELP itself funded the full quote reserve thresholds for one Blitz and one Titan curve, the total would be 45.612775739 SOL. At the reference price used here, that is roughly US$2,519 or KSh328,000. There may also be separate account rent and transaction costs. WELP should not do this merely to make the graduation tracker move. It is market capital subject to loss and price risk, not a fee paid to deploy the product.

## 14. Planning conversion and calculation basis

The reference conversion used in this report is approximately US$55.24 per SOL on 16 December 2026 and KSh130.34 per US dollar, using published historical and indicative exchange-rate references. This implies roughly KSh7,200 per SOL. SOL trades continuously; the number can change materially before a transaction. The actual wallet quote must be expressed in lamports and SOL, while USD and KES are only estimates.

Illustrative conversions:

- Blitz and Titan each have a confirmed 0.0030382 SOL setup debit (0.0030282 SOL rent + 0.0000100 SOL network fee). The combined paid total is 0.0060764 SOL; it is not an unpaid amount due.
- 0.01 SOL is about US$0.55 or KSh72 (the amount paid by each creator per pool launch, not a WELP setup expense).
- 0.009 SOL is about KSh65 (the WELP partner's gross claim allocation per creator launch).
- 0.001 SOL is about KSh7 (the Meteora protocol allocation per creator launch).
- 45.612775739 SOL is about US$2,519 or KSh328,000 (combined migration reserve thresholds, not a setup fee).

These values should be refreshed when preparing a live budget. Exchange providers use spreads and fees. The CBK reference rate is not a payment-provider guarantee. The SOL market price is volatile and may differ from an exchange's execution price.

The most important budget control is to avoid converting every on-chain target into an operating expense. FDV is not a deposit. Quote reserve is not rent. Pool creation fee is not config rent. Token-account rent is not a network transaction fee. A temporary account balance is not automatically spendable revenue. Keep each category separate in the approval screen and in project accounting.

## 15. Release management and Vercel policy

The user has explicitly chosen a bundle-first workflow: no Vercel deployment during active development. The repository now sets `git.deploymentEnabled: false` in `vercel.json`, which Vercel documents as disabling automatic Git deployments for every branch. The existing Ignored Build Step remains as a second defence and returns exit code 0 if a Git event nevertheless reaches the build stage. Vercel's docs distinguish the controls: an ignored build skips the build, while `git.deploymentEnabled: false` is the specific Git-trigger control. An ignored-build event may still appear as a canceled deployment record, so the ignore command alone should not be treated as the strongest quota protection.

A project-level deployment-source allowlist that would permit only manually initiated CLI deployments was attempted through the Vercel project API. Vercel returned HTTP 403 `pro_plan_required`, stating that deployment policies are unavailable to this Hobby team and require Pro or Enterprise. No plan upgrade was made. This report therefore does not claim that a Vercel account-level CLI-only policy is active. The committed `git.deploymentEnabled: false` setting is the available source-controlled way to suppress automatic Git deployments for WELP-UP. A user or authorised operator could still manually initiate a CLI or dashboard deployment; I will not do that without explicit release approval.

GitHub Actions remains the development gate. It performs clean install, lockfile verification, lint, TypeScript check, unit/regression tests, production dependency audit, secret scan and Next.js build. The release branch and the open PR are therefore the bundle and review record. A merge is a source-code action, not a deployment approval.

The manual deployment checklist remains separate. First complete all features and docs. Second verify CI against the exact final commit. Third verify Production variables and the Vercel quota without deploying. Fourth obtain explicit user release approval. Fifth perform one controlled manual deployment and verify the deployed SHA, domain alias, live APIs and transaction disablement. If the deployment quota is unavailable, stop and retain the release bundle. Do not repeatedly trigger deployments or upgrade plans just to test a route.

This rule is configured in this WELP-UP repository. It does not automatically change deployment policies in unrelated projects. I will apply the user's bundle-first/no-Vercel-deployment instruction to future project work as well, and the same source-control setting should be added intentionally to other repositories if they also use Vercel Git integration.

The user should keep the release branch and PR open until the work is ready. If a commit changes code, tests must run again. A green CI run from an older head is not evidence for a later head. Preview status is not a substitute for Production. No wallet transaction is permitted as part of the software bundle.
## 16. Detailed feature roadmap

Phase 1 is the current staged trade UI. It is complete in interface terms: a route exists, the market list is sourced from WELP pool data, users can search and select verified assets, Buy and Sell tabs are present, a wallet status is shown, and the order panel explains that Mainnet trading is disabled. Token details and portfolio link into the route. The UI has no fake quotes or fake tokens.

Phase 2 is quote-only mode. It should be implemented before swap execution. For DBC, fetch pool state and use the exact pinned Meteora SDK to compute a quote, minimum output and current fee schedule. For migrated pools, identify the DAMM v2 pool and obtain a quote from its SDK. Optionally request Jupiter if the mint is eligible. Quotes should expose venue, source slot, expiry, estimated output, min output, slippage and fee. No wallet signature should be requested in this phase. Quote endpoint tests should ensure arbitrary pools and mints cannot be substituted.

Phase 3 is Devnet transaction certification. Run buy, sell, partial sell and full sell for both active DBC and migrated DAMM v2 examples. Include insufficient SOL, missing associated token account, transfer-hook token, Token-2022, failed slippage, stale quote, expired blockhash, user rejection, wallet timeout, RPC timeout, transaction submitted but response dropped, and duplicate retry scenarios. Each test should capture receipts and verify resulting on-chain balances.

Phase 4 is Mainnet canary. Only after configuration and code are reviewed should a limited wallet transaction be submitted. Mainnet canary tests must use small amounts and real explicit user approval. WELP should compare exact transaction instructions with the reviewed quote. Start with one tier and a very small verified amount. Do not activate both tiers just because one succeeds.

Phase 5 is a public rollout. Publish the release notes and exact transaction boundaries. Monitor quote failures, route availability, transaction confirmation, slippage, RPC usage and complaints. Have a global kill switch that turns off new quotes and transactions without hiding the historical token data. Preserve the last known-good release for rollback.

## 17. Testing and acceptance criteria

The market list must never display Devnet tokens as Mainnet assets. It must never accept a mint that is not tied to a verified WELP PoolConfig and pool. It must handle no pools, partial tier availability, API 429, RPC 503 and malformed metadata. Every price must have a real source and timestamp. If price is unavailable, the UI must say so.

The DBC adapter must confirm pool owner, config address, quote mint, token mint, token decimals, pool state and non-migrated status. It must calculate raw input and min output using integer-safe amounts. It must not rely on JavaScript floating-point arithmetic for token balances. It should reject zero, negative, too many decimal places and oversized amounts.

The DAMM v2 adapter must independently verify the migrated pool account, token vaults, fee config, current price and migration state. It must not assume a DBC migration flag proves a DAMM v2 pool or liquidity position is healthy. If the migration destination cannot be found and decoded, disable trades.

Jupiter integration must check input/output mint and amount, quote source, route instructions, slippage and response expiry. It must not add unsupported instructions. It must use a controlled server/API client with current authentication and rate limits. It must not make the WELP UI a generic public swap proxy.

Wallet tests must cover Trust Wallet, Phantom, Solflare, MetaMask and Backpack on desktop and real mobile devices where supported. Connection approval and transaction approval must remain separate. Wallet capability detection must explain whether a wallet supports signTransaction or signAndSendTransaction. A user must always see the exact network. A Mainnet trade must never be redirected to Devnet.

The project test suite must include the new trade terminal contract tests and ensure the UI cannot call a transaction signer while the release gate is closed. The GitHub Actions workflow must run the trade test command on every relevant PR. Manual checks are still required for physical wallet handoff and the actual on-chain program.

## 18. Key risks and mitigations

**False WELP listings.** Mitigation: only display assets that pass the WELP PoolConfig and pool account validation. Never rely on creator-supplied labels alone.

**A DBC pool graduates while a trade quote is open.** Mitigation: re-read pool state immediately before building the transaction, reject the stale DBC route and ask for a fresh DAMM v2 quote.

**A Jupiter route is unavailable.** Mitigation: treat it as optional. Show no route, do not fake a fill, and use the direct certified DAMM v2 path if available.

**A wallet signs a different transaction than the interface reviewed.** Mitigation: compare the actual transaction message, instructions, accounts, signer set and confirmed transaction to the reviewed message. Reject unexpected instructions.

**RPC data is incomplete.** Mitigation: label the response incomplete or stale, rate-limit calls, use Helius capacity appropriately and preserve last known good data. Do not claim a complete market scan if the pool count is truncated.

**Flywheel treasury is compromised.** Mitigation: start with manual multisig control and no broad admin key; later require audited program constraints, recipient allowlists, pause, timelock and independent reconciliation.

**Token price or liquidity is manipulated.** Mitigation: show real reserves and price impact, warn about thin liquidity, avoid recommending tokens and avoid guaranteeing that users can sell at the displayed spot price.

**The team treats target FDV as project cash.** Mitigation: distinguish valuation, reserve, fee, account rent and actual treasury deposits in docs and UI.

**Vercel quota is exhausted.** Mitigation: no Git-triggered deployments, use GitHub Actions to build/test and perform one controlled manual deployment when explicitly approved.

## 19. Recommended immediate priorities

1. Keep PR #101 open and mergeable while it carries the strict Mainnet RPC validator and bundle-first deployment policy.
2. Keep the two fixed Mainnet config environment constants empty by design and discover verified partner accounts dynamically. Both Blitz and Titan are recorded as finalized; repeat partner initialization is permanently closed.
3. Keep the new trade interface visible but disabled until there is at least one verified Mainnet launch and a tested transaction adapter.
4. Finish DAMM v2 migration and swap proof before claiming graduated coins can be traded.
5. Add the quote-only stage before wallet signing.
6. Test real mobile wallet handoff and transaction-review screens.
7. Keep the Flywheel as a business ledger and multisig treasury first; do not create a new Anchor program now.
8. Monitor Helius and Pinata plan usage before paying for higher service tiers.
9. Keep market reserve capital separate from software and account setup budgets.
10. Deploy manually only after the final bundle is complete, reviewed and explicitly approved.

## 20. Final budget recommendation

WELP must maintain a separate partner setup expense ledger from creator launch costs. The partner-owned Blitz PoolConfig cost 0.0030382 SOL (0.0030282 rent + 0.0000100 fee); Titan also cost 0.0030382 SOL (same breakdown). The combined finalized partner setup expense is 0.0060764 SOL. There is no further partner setup transaction or quote due. The partner wallet was payer, fee claimer and leftover receiver for both profiles.

For a creator launch, the current UI estimates approximately 0.008185 SOL of creator-specific PoolConfig rent and approximately 0.015004 SOL of combined mint/vault rent. The creator also pays 0.01 SOL per pool creation to WELP's configured launch-fee mechanism. The prior 0.033189 SOL subtotal excluded first-buy capital. The updated screen defaults the atomic first buy to 0.005 SOL, so the illustrative subtotal is 0.038189 SOL before network fees when that default is selected; exact account rents and message fees still require live quotes. This is a planning subtotal, not a live Mainnet total. The creator transaction path is Mainnet-enabled in source and uses exact simulation-backed quotes for new account rent and compiled-message fees. A real-device creator launch still needs independent end-to-end verification before WELP claims that creator launches are production-proven.

A creator who creates both a new Blitz and a new Titan pool would therefore see an illustrative subtotal of 0.066378 SOL before network fees, assuming two new creator-specific config accounts and two new pools. The 0.01 SOL fee on each pool allocates 0.009 SOL to WELP's partner claim balance and 0.001 SOL to Meteora. The 0.018 SOL partner allocation for two launches is a share of the 0.02 SOL creators paid; it is not an additional creator payment and it is not a WELP setup expense.

The config ownership rule must be explicit in the public flow. WELP's partner admin configs use WELP as leftover receiver. Creator launch configs use the connected creator as leftover receiver and WELP as fee claimer. An unrelated creator cannot reuse WELP's partner-owned config under the current validation. A creator may only reuse an existing creator-owned config when the owner and every immutable configuration field match exactly. The pool directory must be validated against these creator-specific configs before a public Mainnet launch can be considered complete.

Do not budget the 45.612775739 SOL sum of the two migration quote-reserve thresholds as a mandatory project expense. It is not rent, a configuration fee or required WELP funding. It represents the reserve thresholds associated with the two curve profiles. Funding those reserves from WELP would be optional market capital, with market and price risk.

Do not include the creator's PoolConfig rent, mint/vault rent or launch fee in WELP's own partner-config budget. Do not add the 0.009 and 0.001 SOL allocations on top of the gross 0.01 SOL creator launch fee. Do not call rent refundable unless the relevant account close path has been verified. Do not present a quote-reserve threshold or FDV target as money a creator or WELP must deposit.

The full 11,000-word companion report, [WELP Two-Tier Configuration and Creator Launch Cost Breakdown](WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md), contains the complete line-item definitions, ownership model, examples for one or two creators, cost calculation methodology, transaction and rent treatment, public preview requirements and release checklist. It should be read alongside this product audit before any cost UI or Mainnet configuration is approved.

Use the existing service tiers until measured usage requires an upgrade. Do not commission a Flywheel contract yet. The immediate engineering priority is to make config ownership and creator-specific config discovery correct, implement live creator-side rent and fee quotes, finish DBC/DAMM v2 quote and swap paths, test wallet signing on real mobile devices, and verify the production RPC policy before any Mainnet initialization. No PR merge, Vercel deployment or wallet transaction is part of this documentation change.

## 21. Sources and pricing references

All prices and plan details below were checked for this planning report on 16 December 2026. Service providers can change prices and terms.

- Solana transaction fees: https://solana.com/developers/docs/core/fees/fee-structure
- Solana account rent: https://solana.com/developers/docs/core/rent
- Solana transaction limits and blockhash behaviour: https://solana.com/developers/docs/core/transactions
- Meteora DBC SDK: https://github.com/MeteoraAg/dynamic-bonding-curve-sdk
- Meteora DAMM v2 SDK: https://github.com/MeteoraAg/cp-amm-sdk
- Jupiter Swap API v2: https://github.com/jup-ag/docs/blob/main/swap/index.mdx
- Helius pricing: https://www.helius.dev/pricing
- Pinata pricing: https://pinata.cloud/pricing
- Reown pricing: https://reown.com/pricing
- Vercel Ignored Build Step behaviour: https://vercel.com/kb/guide/how-do-i-use-the-ignored-build-step-field-on-vercel
- Published illustrative Solana audit-cost benchmark: https://orivions.com/blog/solana-smart-contract-audit-cost
- SOL historical reference: https://finance.yahoo.com/quote/SOL-USD/history/
- USD/KES published reference for 16 December 2026: https://radiogeneration.co.ke/business/markets/exchange-rates/usd

**Financial and engineering note:** The prices in this report are planning inputs, not investment, legal, tax or engineering guarantees. All Mainnet transaction costs must be queried from the actual network and exact compiled transaction. Smart-contract audit and contractor work must be scoped with written bids.

## Current-status correction (20 December 2026)

The 17 December follow-up above is a historical snapshot and must not be treated as the current Mainnet status. Since then, a Trust Wallet Mainnet creator launch and atomic first-buy receipt was confirmed on 18 December 2026; Mainnet DBC buys/sells and original-creator DBC fee claims are enabled within verified-pool rules. General partner claims remain restricted to the exact one-pool admin pilot.

For migration, the immutable WELP DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation. Meteora's published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools, while WELP Blitz/Titan use custom 14.617236932 / 30.995538807 SOL thresholds. Additional conditional keeper eligibility is not verified for WELP pools, so automatic migration must not be promised. WELP's manual migration submission and integrated DAMM v2 position-fee claims remain disabled. See [docs/RELEASE_GATES.md](RELEASE_GATES.md) and [docs/PRODUCTION_AUDIT_2026-12-20.md](PRODUCTION_AUDIT_2026-12-20.md) for the current evidence boundary.
