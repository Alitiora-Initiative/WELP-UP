# WELP UP

**Non-custodial Solana token launchpad and trading terminal built on Meteora Dynamic Bonding Curve (DBC) and DAMM v2.**

WELP UP is a browser application for creating and exploring SPL tokens on Meteora DBC, trading on the DBC curve, reading fee balances, and verifying DAMM v2 graduation and position locks. Transactions are assembled with the official Meteora SDKs, simulated against the selected Solana cluster, and signed by the connected Wallet Standard wallet or Trust Wallet. WELP does not hold wallet private keys.

> **Stage 1 network:** Devnet. `ACTIVE_CLUSTER` is hard-set to `devnet`. `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` are intentionally blank until a PoolConfig is created and independently verified on its own cluster. No Devnet address, token mint, pool, or transaction is claimed in this README before the real Devnet lifecycle has produced one.

## Protocol architecture

- **Curve program:** Meteora Dynamic Bonding Curve, already deployed at `dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN`.
- **Graduation:** Meteora DAMM v2. WELP uses Meteora's deployed programs and SDKs; Stage 1 does not deploy a custom Rust program.
- **Client transaction flow:** build the exact Meteora SDK transaction → simulate it on the active cluster → show a wallet approval → confirm on-chain → re-read the affected accounts. There is no server-side signer.
- **Wallet adapters:** Solana Wallet Standard (including Trust Wallet when exposed through its supported provider) and Trust Wallet's iOS DApp-browser Solana provider.
- **Data:** DBC PoolConfig/VirtualPool accounts, SPL token accounts, parsed successful swap transactions, real vault-balance deltas, and DAMM v2 Position/NFT-custody accounts. Empty or unavailable data stays empty or unverified; sample transactions/candles/addresses are not invented.

### Launch economics configured for Stage 1

| Setting | Target |
|---|---:|
| Quote token | Native SOL / WSOL |
| Token standard and supply | SPL · 1,000,000,000 tokens · 6 decimals |
| Initial virtual market-cap target | 18 SOL |
| Graduation quote-reserve threshold | **35 SOL** |
| Pool-creation fee | **0.01 SOL** |
| Meteora protocol part of creation fee | **0.001 SOL (10%)** |
| Partner part of creation fee | **0.009 SOL (90%)** |
| Starting / ending base fee | 20% / approximately 1% |
| Exponential scheduler | reduction factor **247**, 120 one-slot periods |
| Trading-fee collection mode | QuoteToken |
| Creator / partner trading-fee allocation | 50% / 50% of the creator/partner fee share |
| Intended permanent DAMM v2 liquidity allocation | 50% creator / 50% partner |

The 35 SOL target is a quote-reserve migration threshold, not a promise about market capitalization or the amount a creator must personally contribute. Meteora's protocol share is applied according to its deployed DBC fee rules; the 0.01 SOL creation-fee split is 90% partner and 10% protocol. The on-chain PoolConfig is authoritative and the app refuses a config that fails its expected fields.

## Network and public configuration

File: `src/config/launchpad.ts`

- `ACTIVE_CLUSTER = 'devnet'`
- `PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr'`
- `DEVNET_DBC_CONFIG = ''` until the live Devnet script creates and verifies the account.
- `MAINNET_DBC_CONFIG = ''` until the founder initializes the reusable Mainnet PoolConfig from the Rewards page and the verified public address is explicitly added to source.
- Browser reads and wallet transactions use the public RPC for the selected cluster. Server-side read/Devnet operations use existing configured RPC credentials when present.

A blank PoolConfig address is a real configuration state, not an invitation to fabricate demo pools. The API returns a not-configured response until the cluster has a verified address. Do not copy a Devnet address into the Mainnet field or vice versa.

## Mainnet PoolConfig activation

The `/rewards` page contains **Admin: Initialize Mainnet DBC Config** only while `MAINNET_DBC_CONFIG` is blank and the connected wallet matches the partner public key above. The founder can use Trust Wallet on an iPhone 8:

1. Open the official WELP UP site inside Trust Wallet's iOS DApp browser.
2. Select the Solana account whose address is exactly `Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`.
3. Open **Rewards**. Connect Trust Wallet if the partner connect prompt is shown.
4. Confirm the card title **Admin: Initialize Mainnet DBC Config** appears. A different address does not get the admin card.
5. Tap **Create Mainnet DBC Config**. WELP builds `createConfig2`, reads rent and transaction-fee estimates from Mainnet, and simulates the exact transaction before Trust Wallet presents the signing prompt.
6. Review the address, transaction and network in Trust Wallet. Sign only if the request is the expected Meteora DBC PoolConfig creation.
7. After confirmation, the card verifies the on-chain config and shows its public address. Add that address to `MAINNET_DBC_CONFIG` in `src/config/launchpad.ts`, then commit/deploy the public config update to activate Mainnet reads.

Planning reserve: approximately **0.008185 SOL** PoolConfig account rent plus a **0.005 SOL** gas buffer, or about **0.013185 SOL** total before live transaction-fee variance. The planning budget is approximately **US$0.86 with headroom**; SOL price and network fees fluctuate. The card uses the exact Mainnet rent and fee estimate before the user approves. Rent is account funding, not a WELP fee. Pool-creation fees are separate and are not charged just for creating the reusable PoolConfig.

No seed phrase, private key, `PARTNER_PRIVATE_KEY`, or new secret is required. The generated config-account keypair exists only in browser memory and is wiped after the confirmed transaction.

## Live transaction paths

- **Create + first buy:** Meteora DBC SDK `createPoolWithFirstBuy`; the new mint keypair is generated locally, partially signs the prepared legacy transaction, and is cleared from memory after the wallet flow.
- **Curve trades:** DBC `swapQuote2` and `swap2`; the quote and exact message are simulated before the wallet prompt.
- **Graduated trades:** derive and verify the official DAMM v2 pool for the migrated DBC pool, then build an exact-in DAMM v2 quote/swap. DBC swap is refused after migration.
- **Fee claims:** creator and configured partner claim builders use Meteora's DBC SDK and require the exact creator or fee-claimer authority.
- **Migration:** Meteora's DBC migration builder creates the DAMM v2 migration transaction; it is submitted only when the on-chain quote reserve meets the config's threshold.
- **LP-lock status:** a migrated flag alone never means "locked". The API decodes DAMM v2 Position accounts, checks permanent/unlocked/vested liquidity and verifies the canonical position-NFT custody account. Incomplete evidence is labeled **unverified**.

The Devnet E2E script is designed to create a permanent WELP test config with the public partner claimer and a separate isolated temporary config whose fee claimer/creator is the ephemeral test wallet. The separate config lets the test sign both creator and partner claims without changing the public partner address. The script generates its payer in memory and erases all temporary keypairs on exit.

## Devnet certification status

No verified Devnet PoolConfig, test mint, pool address or transaction signature is published here yet. The live lifecycle must complete successfully before addresses are written into this section. The script records the actual airdrop/faucet response, config creation, create-with-first-buy, later buy, sell, creator claim, partner claim, API/candle checks and migration readiness. A faucet error is an explicit blocker—not a synthetic address or a skipped success.

Run:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run launchpad:devnet-e2e
```

The GitHub Actions pipeline additionally runs focused regression tests, browser viewport checks and dependency audits. The full live Devnet lifecycle requires an available, funded public faucet. A successful local unit suite is not proof of a successful on-chain lifecycle.

## Responsive UI targets

- **iPhone 8:** 375 × 667 CSS pixels; no horizontal overflow and reachable wallet actions.
- **Small laptops:** 1024–1366 px; launch, trading and rewards layouts collapse to readable columns.
- **Desktop:** 1440 px and wider; wide data views with bounded readable content.

The Rewards admin card and wallet controls have dedicated responsive coverage in the browser test suite. Test real Trust Wallet iOS DApp-browser behaviour separately from Chromium viewport simulation.

## Existing environment secrets only

- `HELIUS_API_KEY` — optional existing server-side Devnet/Mainnet RPC credential.
- `HELIUS_RPC_URL` — optional existing Mainnet server-side HTTPS RPC endpoint.
- `PINATA_JWT` — existing server-only metadata-pinning credential.

Do not add or request `PARTNER_PRIVATE_KEY`, a server signer, a wallet-connect project secret, or new environment variables for Stage 1. Public addresses and config values are not secrets.

## Repository structure

- `src/config/launchpad.ts` — cluster, public config addresses, program ID and targets.
- `lib/launchpad/meteora-config.ts` — canonical config builder and parameter validation.
- `lib/meteora-dbc-transactions.ts` — DBC create, swap, claim and migration transaction builders.
- `lib/meteora-damm-v2.ts` — post-graduation DAMM v2 swap builder.
- `lib/meteora-wallet.ts` — Wallet Standard and Trust Wallet signing/simulation helpers.
- `lib/server/damm-v2-lock.ts` — independent DAMM v2 position and NFT custody verifier.
- `scripts/devnet-e2e.ts` — ephemeral-key Devnet lifecycle.
- `app/api/pools/` — live pool, detail, trade and candle APIs.

See [Meteora integration](docs/METEORA_DBC_INTEGRATION.md), [architecture](docs/ARCHITECTURE.md), [release checks](docs/RELEASE_GATES.md), and [operations](docs/VERCEL_DEPLOYMENT_RUNBOOK.md).

## Risk and status disclosures

WELP is a non-custodial interface, not a guarantee of token safety or liquidity. Transactions on Solana are irreversible after finalization. A token mint, metadata URI, DBC curve, DAMM v2 pool, permanent LP lock, and audited protocol are distinct things and must not be conflated. Token screens, prices, market cap, quotes and historical trade data can be incomplete or stale. Users must review the actual signing prompt and use funds they can afford to lose.

The app does not autonomously trade or claim that a transaction succeeded before on-chain confirmation. No custom Stage 1 Rust program is deployed.