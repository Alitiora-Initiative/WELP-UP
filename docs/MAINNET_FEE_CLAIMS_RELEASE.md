# Mainnet DBC fee-claim release

**Current code state: creator DBC trading-fee claims enabled for every verified WELP launch; global WELP partner claims remain disabled, except for the existing one-pool admin pilot.**
**Creator authorization: the connected wallet must equal the original creator stored in the live Meteora DBC pool account.**
**Mainnet claim flow: quote-first simulation, exact Meteora SDK rebuild, serialized compiled-message comparison, explicit wallet signature, signed-message verification, receipt and SOL balance-delta verification.**
**Production verification:** merged to `main` and deployed to `welpup.fun` on 20 December 2026 as release SHA `d46819cbdead1abb92b34673fe1483b8ddd2b581` (Vercel deployment `dpl_8Q4xBmVLmvdXofM7LBz5DKJgc2ru`, READY). The live status API reports creator claims enabled, global partner claims disabled and the exact one-pool admin pilot enabled.
**Claims submitted by WELP: no.**

## Scope and roles

WELP has three distinct Meteora DBC claim paths:

- **Creator DBC trading fees:** enabled for every verified WELP Mainnet launch. A user can claim only the creator share belonging to a pool where their connected wallet is the original on-chain creator. No fixed creator address, pilot pool or Trust Wallet allowlist is used for this role.
- **Partner DBC trading fees:** belong to the WELP partner fee-claimer recorded in the immutable PoolConfig. Global partner claims remain disabled; the existing one-pool admin pilot is a separate restricted exception.
- **Partner pool-creation fee claim:** belongs only to the configured WELP partner fee-claimer. It is not a creator reward and remains under the same restricted partner pilot.

The browser checks the connected account against the on-chain pool creator before preparing a creator claim. The server independently checks that the pool and mint appear in the complete verified WELP directory, reads live Meteora pool/config/mint state, confirms the signer is the live pool creator, verifies the claimable balance, rebuilds the exact SDK instruction and compares the serialized compiled Solana message before simulation or relay. This preserves exact program IDs, instruction order, account addresses, transaction-wide signer/writable privileges, fee payer and blockhash without comparing decompiled per-instruction flags that Solana reconstructs from message-global privileges. Every user must sign their own transaction; WELP never holds the creator's wallet key.

DBC trading-fee claims are available only while the pool remains on the DBC curve. After graduation, DBC trading-fee claims are unavailable. DAMM v2 LP fee collection requires a separate position/escrow integration and independent validation; this release does not claim to support it.

## Current code boundary

- MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED is enabled for all verified WELP creator pools; only the original creator can claim a verified, non-migrated pool's creator allocation.
- MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED is enabled for every verified WELP pool, but only PARTNER_FEE_CLAIMER can initiate a pool-creation-fee claim. The configured WELP share is 0.009 SOL per 0.01 SOL launch fee; Meteora receives 0.001 SOL.
- MAINNET_DBC_FEE_CLAIMS_ENABLED remains false for general WELP partner trading-fee claims. The one-pool partner trading-claim pilot is retained for the recorded WELP partner wallet, its verified pool and exact mint.
- Platform pool-creation-fee claims are manual only: the page prepares and simulates the exact SDK transaction, shows the destination and costs, then waits for the partner wallet's explicit signature. No background claim, server signer or automatic SOL transfer exists.
- The existing Devnet claim helper remains Devnet-only.
- The dedicated Mainnet fee-claim RPC policy uses a separate endpoint. It does not share the DBC buy/sell broadcast allowlist.
- Mainnet claims require Wallet Standard signTransaction support so WELP can inspect the user's signed bytes before forwarding them. Sign-and-send-only wallets are rejected for fee claims.
- Rewards shows a public, read-only platform ledger and a separate wallet-scoped creator ledger. Each creator sees only pools where their wallet is the original on-chain creator; only the configured platform wallet sees WELP launch-fee claim actions.
- /api/status and /api/meteora-dbc/status report creator, platform pool-creation and general partner trading-claim availability separately.
- This feature does not change Mainnet buy/sell or DAMM v2 migration settings.

## Read-only readiness check

Run from a trusted environment with the existing HELIUS_API_KEY configured:

```powershell
npm run launchpad:mainnet:claims-check
```

Or use the manual GitHub Actions workflow:

.github/workflows/mainnet-fee-claims-check.yml

The checker verifies the Mainnet genesis hash, reads the complete verified WELP pool directory, inspects live DBC pools and PoolConfigs, reads accrued creator and partner fee metrics, builds the SDK creator/partner/pool-creation instructions, and simulates eligible positive-balance instructions. It reports network fees, rent and payer funding gaps. It skips DBC trading-fee claims for migrated pools.

**The checker has no keypair, wallet signer or broadcast path.** A successful simulation is not a claim, receipt, audit or authorization to submit.

## Release checklist

- [x] Creator claim authorization is role-specific: any verified WELP pool's original on-chain creator may claim that pool's creator share.
- [x] WELP pool-creation fees can be claimed across verified WELP pools only by the configured platform wallet; the 0.009 SOL WELP share is kept separate from the 0.001 SOL Meteora share.
- [x] General partner trading-fee claims remain restricted to the existing exact one-pool pilot; they are not part of the platform launch-fee claim permission.
- [x] The Mainnet fee-claim RPC independently verifies the complete directory, live on-chain pool/config/mint, creator authority, role-specific claim amount and exact SDK-built transaction.
- [x] Mainnet `/api/pools` is fail-closed when cursor-paginated creator PoolConfig discovery is missing, interrupted or contains a matching WELP candidate that failed profile validation. The directory now fails closed unless Helius cursor pagination for creator-owned PoolConfigs completes and every matching WELP profile candidate passes validation; `/api/pools` returns an unavailable/incomplete response instead of marking the default-only fallback as complete.
- [x] Quote-first UX shows claim proceeds, source slot, network fee, rent, destination wallet, refunds, net debit/funding gap and quote expiry.
- [x] DBC trading-fee claims are blocked after graduation; DAMM v2 LP fee claims remain a separate future integration.
- [x] The initial Trust Wallet readiness run (#2, GitHub Actions 50581203979) simulated the three claim types for the original pilot pool. It submitted no signatures or transactions. This evidence does not substitute for tests using other creator wallets and pools.
- [ ] Independently review the creator claim policy and transaction layout against the installed Meteora SDK version and live program IDL.
- [ ] Add/execute Mainnet negative-case tests using at least two distinct creator wallets and more than one verified creator-owned pool: wrong creator, wrong partner, wrong pool/config, altered instruction, zero fee balance, insufficient funds, expired blockhash, wallet rejection, RPC timeout and uncertain/duplicate submission.
- [ ] Complete real-device wallet tests with creator wallets other than the WELP partner wallet. Confirm signTransaction, signed message integrity, confirmed receipt, destination balance delta and post-claim metrics.
- [ ] Confirm the rewards feed discovers every verified WELP pool (complete pagination) and the UI only exposes claims on pools owned by the connected creator.
- [ ] Obtain code review and CI approval, then merge the feature branch.
- [ ] Deploy only through the protected production workflow after checking the Vercel daily allowance and explicitly approving one deployment.
- [ ] Treat post-graduation DAMM v2 LP fees, DBC surplus withdrawals and migration-fee withdrawals as separate releases. Do not label them as supported creator DBC fee claims.

## Accounting distinctions

- The configured gross DBC trading-fee allocation is 40% creator / 40% WELP partner / 20% Meteora.
- The configured pool-creation fee is 0.01 SOL, with a 0.009 SOL WELP platform share and 0.001 SOL Meteora share. It is not paid to the creator and is not automatically deposited into the platform wallet; the configured partner fee-claimer must visit Rewards, review and sign a separate claim for each eligible pool.
- The public pool feed reports the PoolConfig fee setting separately from accrued DBC trading fees. It also decodes Meteora's live `creationFeeBits`: partner claimed is bit `0b10`, protocol claimed is bit `0b01`. This tells the UI whether the partner creation-fee claim has been marked claimed on-chain; it is not a separate balance counter.
- The 20 December 2026 read-only Trust Wallet check simulated a 0.009 SOL partner pool-creation share successfully, with a 0.000005 SOL network fee and no funding gap. It submitted no signature or transaction; this was not a payment.
- Actual claim proceeds must be verified from the confirmed receipt and destination-wallet balance delta.
- The Rewards platform and creator lifetime ledger uses only complete verified on-chain pool discovery. Meteora's cumulative `totalTradingQuoteFee` metric is split by the on-chain PoolConfig's `creatorTradingFeePercentage`; the remaining amount is the partner allocation. Current creator/partner claimable balances come from the live pool account. Previously claimed lifetime earnings are calculated as the cumulative allocation less the remaining accrued amount, with pool graduation shown separately for creators.
- WELP's launch-fee lifetime total is derived by summing the configured pool-creation partner share across verified pool accounts; `creationFeeBits` identifies whether that pool's partner share has already been claimed. The public leaderboard ranks creator lifetime allocations from cumulative on-chain DBC metrics.
- Claim receipts, transaction signatures and wallet history remain on Solana. Rewards links directly to the platform wallet, creator wallets and verified pool accounts in Solana Explorer; it does not create an off-chain shadow balance or separate fee database.
- Creator claims do not enable general partner trading claims, trading, migration or DAMM v2 withdrawal paths.
