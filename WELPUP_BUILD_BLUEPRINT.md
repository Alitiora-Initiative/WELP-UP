# WELP UP — Runtime and Transaction Blueprint

**Product:** Non-custodial Solana launchpad on Meteora Dynamic Bonding Curve (DBC)  
**Active cluster:** `mainnet-beta`  
**Application:** Next.js, React and TypeScript  
**Status date:** 28 December 2026

> This file describes the current Mainnet product. Devnet configurations and certification records are historical/test-only and are not selected by the active application.

## 1. Product boundary

WELP UP discovers and displays pools associated with verified WELP-owned Meteora DBC PoolConfigs. It supports creator-owned Mainnet PoolConfig setup and atomic DBC pool creation plus a positive creator-selected first buy; Mainnet DBC buys/sells for verified, non-graduated pools; original-creator DBC fee claims; and separate manual WELP platform pool-creation-fee claims.

The product does not custody assets or hold signing keys. Every on-chain action is wallet initiated and user approved. Server routes read state and enforce narrow per-action policies; they must not become generic transaction broadcasters.

## 2. Current production feature switches

| Capability | Current state | Scope |
|---|---|---|
| Mainnet cluster | Enabled | Production is pinned to Solana Mainnet Beta. |
| Creator launches | Enabled in code | Creator-owned immutable PoolConfig plus atomic pool/positive first-buy path; broader wallet/device certification is incomplete. |
| DBC buys and sells | Enabled | Verified, non-graduated WELP pools only. |
| Original-creator DBC fee claims | Enabled | Connected signer must equal the live on-chain creator; verified, non-migrated pools only. |
| WELP platform pool-creation-fee claims | Enabled | Configured `PARTNER_FEE_CLAIMER` only; all verified WELP pools; manual wallet approval. |
| General WELP partner DBC trading-fee claims | Disabled | Exact one-pool admin pilot only. |
| WELP-managed Mainnet DAMM v2 migration | Disabled | The PoolConfig destination remains DAMM v2; WELP does not submit its own Mainnet migration. |
| Integrated DAMM v2 position-fee claims | Disabled | Requires separate position/escrow implementation and evidence. |
| Graduated-pool swap route | Disabled | DBC route rejects migrated pools; no WELP DAMM v2/Jupiter execution fallback is enabled. |

The legacy `mainnetEnabled=false` value in status is not a master switch. Consumers must inspect the feature-specific fields.

## 3. Immutable launch profile invariants

- Blitz initial/graduation FDV targets: 18 / 35 SOL; quote-reserve threshold: 14.617236932 SOL.
- Titan initial/graduation FDV targets: 28 / 85 SOL; quote-reserve threshold: 30.995538807 SOL.
- Blitz permits creator-selected positive whole-token supply up to 1,000,000,000; Titan uses 1,000,000,000.
- DBC base-token decimals: 6–9; quote-token decimals: 9.
- Anti-sniper opens at 99%, duration 1–5 minutes, linear or exponential decay, ending cap 1%–5%.
- Creator-owned PoolConfigs are immutable and must match the connected creator wallet and every relevant profile value exactly before reuse.
- The existing partner-owned Blitz/Titan configs are finalized and must not be initialized again or treated as universal creator configs.
- Pool creation fee: 0.01 SOL; configured allocation 0.009 SOL WELP partner / 0.001 SOL Meteora.
- DBC trading-fee allocation: 20% Meteora, 40% creator, 40% WELP partner in the standard verified WELP profile.

The first-buy amount must be positive in the current creator launch path. Pool-only/no-buy launch is not supported in this release.

## 4. Runtime architecture

- **Browser:** Next.js UI, Solana Kit, Wallet Standard; creator/trader wallet supplies signatures.
- **Server:** validates public inputs, queries RPC/DAS and applies action-specific policy to quote/simulation/confirmation/relay routes.
- **Helius:** server-only account discovery, program state reads, parsed transaction and DAS metadata access. Credentials are never client variables.
- **Meteora DBC SDK:** pinned dependency for PoolConfig/VirtualPool decoding and DBC transaction construction.
- **Meteora CP-AMM SDK:** pinned dependency available for the DAMM v2 integration surface; dependency presence does not enable a Mainnet migration or fee claim.
- **Pinata:** server-minted short-lived upload URL and metadata pinning; creator media and JSON are public IPFS content.
- **External market context:** DEX Screener SOL/USD reference, Jupiter Price API v3 and GeckoTerminal; read-only and never used as an executable quote.
- **Persistence:** current market/fee read model uses Solana and provider reads; there is no off-chain fee-claim database.

## 5. Pool discovery contract

1. Discover partner-owned PoolConfigs using cursor-paginated program account discovery.
2. Verify Meteora program owner, discriminator, account layout and supported SDK decoding.
3. Verify the WELP partner fee-claimer, WSOL quote mint and the full immutable supported profile.
4. Discover VirtualPool accounts under each verified config with complete cursor pagination.
5. Verify each pool's account owner, mint, config association, quote mint, reserves, creator and migration state.
6. Derive token metadata, reserves, price, fee fields and trade context from returned source data.
7. Mark the feed operational only when all required discovery pages and config checks complete.

If RPC is rate-limited, pagination is incomplete or a matching candidate fails validation, return an explicit unavailable/incomplete state. Do not fabricate an empty list or publish partial totals, claims or rankings as complete.

## 6. Transaction invariants

Every enabled transaction path must:
1. Confirm Mainnet genesis/cluster.
2. Re-read and validate the exact pool/config/mint and wallet role.
3. Obtain a fresh quote or exact cost estimate.
4. Build with the installed pinned Meteora SDK types and methods.
5. Simulate the exact transaction message.
6. Present input/output, minimum output or claim amount, destination, network fee, rent, expiry and relevant slippage.
7. Obtain explicit wallet approval.
8. Verify signed bytes/message integrity for routes requiring it.
9. Confirm the exact signature and read the resulting state/balance back.
10. Treat timeouts as uncertain; inspect the signature before retrying.

Never use a private key on the server. A relay accepts only the exact action-specific instruction/program/account shape; reject unknown programs, extra instructions, wrong accounts and unknown signers. DBC trade and DBC fee-claim policies remain separate.

## 7. Fee-claim boundaries

### Creator DBC fee claims
- Enabled for the original on-chain creator of a verified WELP pool.
- The pool must remain on DBC for the DBC claim path.
- Server verifies complete directory membership, config/pool/mint state, creator authority, positive claim amount and exact SDK-built instructions.
- The creator wallet signs; no automatic claim occurs.

### WELP pool-creation fee claims
- Enabled across verified WELP pools.
- Only `PARTNER_FEE_CLAIMER` can initiate the WELP 0.009 SOL share of an eligible 0.01 SOL pool-creation fee.
- Manual quote, simulation, destination/cost review and wallet signature are mandatory.
- The 0.001 SOL Meteora share is separate.

### Partner DBC trading-fee claims
- Global permission remains false.
- Exact one-pool admin pilot remains the only exception.
- The platform pool-creation-fee permission must never be used to broaden partner trading-fee claims.

Current accrued balances come from live pool state. Lifetime creator/partner allocation derived from cumulative trading-fee metric and the PoolConfig percentage can differ by a few lamports because the protocol rounds per trade. Derived lifetime values must be labelled as estimates.

## 8. Graduation and DAMM v2

The DBC PoolConfigs target DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. The allocation is configuration only until actual DAMM v2 pool, position and escrow accounts are decoded and verified.

Meteora's published standard WSOL keeper threshold is 10 SOL. WELP uses custom quote-reserve thresholds (14.617236932 SOL Blitz / 30.995538807 SOL Titan), and additional conditional keeper eligibility has not been confirmed. WELP's own Mainnet migration submission and integrated DAMM v2 position-fee claims remain disabled. One Blitz Devnet migration/position test passed and is Devnet-only evidence.

## 9. Live release evidence — 28 December 2026

- Protected Production workflow: run [52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840), completed successfully.
- Source SHA: `9478c4be55c9ee56755af94e4074e3c600b67df1`.
- Vercel deployment: `dpl_Y4ZHuiwwGrEoic19zdWigtp7A22z`, READY, alias `welpup.fun`.
- `/api/status`: HTTP 200; exact release SHA; feature-specific creator, platform-creation and partner-trading claim flags returned.
- `/api/pools`: HTTP 200 at final check; `state=operational`; one verified pool; cursor pagination and PoolConfig discovery complete; no scan errors.
- One earlier pool request returned 503 on an RPC rate limit and correctly failed closed. A subsequent retry recovered. Availability is not guaranteed.
- The verified pool `Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ` reported `partnerPoolCreationFeeClaimed=false`, so its WELP 0.009 SOL creation-fee share was still unclaimed at the check. No claim was submitted by this verification.

## 10. Core safety invariants

1. Never fabricate tokens, pools, price, reserve, volume, candles, fee accrual or claims.
2. Keep Devnet and Mainnet datasets separate.
3. Use raw integer on-chain amounts and format only at the UI boundary.
4. Label total-supply valuation as FDV, not circulating market cap.
5. Distinguish configuration from live account state and live account state from transaction receipts.
6. Distinguish accrued, claimable, claimed and reconciled fee amounts.
7. No action occurs without a fresh review and explicit wallet approval.
8. A successful CI run or deployment does not prove every wallet path or protocol behavior.
9. When unsure, fail closed and show the exact unavailable reason.
10. Keep Mainnet migration, LP position claims and graduated-pool trading disabled until their own gates pass.
