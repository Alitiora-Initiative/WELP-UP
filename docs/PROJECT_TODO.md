# WELP-UP project todo — 22 December 2026

This is the project backlog for the creator-launch purchase choice and community-funded locked-liquidity work. A checkbox is marked complete only after code review, tests, on-chain verification where required, and a Production release when the item is user-facing.

## P0 — Creator launch: first buy is optional

**Status: implementation on feature branch; review, CI and Production deployment still pending.**

- [x] Remove the forced default first-buy amount from the Creator Studio; the input is blank by default.
- [x] Allow blank input to create the DBC pool without a purchase instruction.
- [x] Allow a creator-entered positive amount to use Meteora's SDK `createPoolWithFirstBuy` path atomically with pool creation.
- [x] Use Meteora's `enableFirstSwapWithMinFee` exception only for the optional bundled first swap; later trades continue through the timestamp-based anti-sniper schedule.
- [x] Include the optional SOL amount, minimum token output, 5% maximum slippage and complete live cost quote before requesting a wallet signature.
- [x] Do not impose a WELP product maximum or fixed preset amount. Explain technical limits accurately: available wallet SOL, on-chain u64 amount range, transaction encoding/size, SDK quote validity, price impact and exact executable output.
- [x] Require a refreshed quote if the creator changes the first-buy amount after preparation.
- [x] Preserve the 18 December Mainnet WLP launch receipt and actual 0.0262512 SOL debit as immutable history; label its 0.000123 SOL first buy as the amount chosen for that earlier launch, not a requirement for future launches.
- [x] Keep two strict RPC transaction paths: pool-only initialization, and the exact SDK pool-plus-optional-first-buy transaction. Reject arbitrary transfers, extra instructions, unrecognized signers or writable accounts.
- [ ] Run the complete unit, integration, lint, typecheck, dependency, secret-scan and production-build checks on the feature branch.
- [ ] Review the diff for stale no-buy-only copy, wallet-balance edge cases, quote arithmetic, temporary WSOL rent/refund treatment, and signature/read-back behavior.
- [ ] Merge only after CI and code review pass.
- [ ] Deploy using the protected Production workflow after explicitly checking Vercel's daily deployment allowance.
- [ ] Verify the Production release SHA, live launch page, `/api/status`, exact quote behavior, no-buy launch simulation and optional-buy launch simulation. No Mainnet transaction should be used merely to test deployment.

## P1 — Community / project-funded locked liquidity

**Status: architecture research; not implemented. No donation wallet or liquidity-deposit transaction is enabled.**

**SDK findings (22 December 2026):** the DAMM v2 generated `create_position` instruction describes its `payer` as "can be anyone", separately from the position `owner`. However, the SDK's convenience `createPositionAndAddLiquidity` method uses the same `owner` signer as the payer, token-account owner and signer for subsequent `addLiquidity`; `permanentLockPosition` also requires the position owner signer. Therefore "donor pays for a project-owned position" is not a one-call convenience method today. The project must choose one reviewed flow: (a) supporters donate both pool assets into a project/multisig treasury and the treasury owner signs position creation, liquidity addition and permanent lock; (b) an independently assembled instruction transaction uses a third-party payer only for account creation while the project owner controls the position and signs add-liquidity/lock, with both assets already held in project-owned token accounts; or (c) supporters keep ownership of their own positions and permanently lock them themselves, in which case the position is supporter-owned, not project-owned. Do not blur these models.


### Before DBC graduation: supporters can contribute to curve reserves by buying

- [ ] Design an optional public "support the launch" / "buy the coin" entry point using the already-verified WELP DBC pool and ordinary, wallet-approved DBC buy transactions.
- [ ] Disclose that this is a real token purchase, not a donation or a direct LP deposit: the supporter pays SOL and receives WLP at the current curve price.
- [ ] Show reserve progress and the SDK-derived graduation threshold, exact quote, minimum output, slippage, impact, DBC fees and wallet approval.
- [ ] Confirm with live Mainnet reads that additional quote reserves increase the actual migration progress for the selected pool.
- [ ] At migration, verify the resulting DAMM v2 pool, position NFTs, escrow/lock accounts, amounts, ownership and permanent-lock fields. The existing 50% partner / 50% creator configuration applies to configured migration liquidity; it must not be overstated as a guarantee about any extra later deposit.
- [ ] Do not describe supporter buys as "locked LP donations"; supporters receive tokens and remain holders with normal market risk.

### After DAMM v2 graduation: project-owned, supporter-funded permanent-lock positions

**Preferred architecture found in the current Meteora DAMM v2 SDK:** project owns the position NFT; contributor is granted only the temporary `AddLiquidity` and `LockPosition` delegate permissions, and funds the pool from the contributor's own token accounts.

- [ ] Confirm WELP's target Mainnet DAMM v2 program and deployed IDL expose the v1.4.4-or-later delegate instructions and permission validation; the repository implementation must pin and test the exact SDK dependency instead of relying on upstream `main`.
- [ ] Create a separate DAMM v2 position whose Token-2022 position NFT is owned by the WELP project treasury/multisig. Keep this position distinct from the original 50/50 migration positions; it increases the pool's aggregate permanently locked liquidity without rewriting the configured creator/partner allocation.
- [ ] Project-owner grants a supporter the minimum permission set only: `PositionDelegatePermission.AddLiquidity` (bit 0) plus `PositionDelegatePermission.LockPosition` (bit 7). The SDK's `encodeDelegatePermissions` ORs these bits, giving permission mask **129**. Do not grant `RemoveLiquidity`, `ClaimPositionFee`, `ClaimPositionFeeToOwner`, `ClaimReward` or any broader permission by default.
- [ ] Grant permission through the SDK's `updateDelegatePermission`, which approves the delegate on the position NFT Token-2022 account (approval amount 0 for the NFT ownership token) and writes the on-chain permission bitmask in the same transaction. The project owner must sign this grant; it does not transfer or sell the position NFT.
- [ ] Supporter holds the required two pool assets (for example WLP plus SOL/WSOL) in their own token accounts. The add-liquidity call uses the supporter/delegate as payer and signer and uses the project's position NFT account as the target position. The supporter therefore supplies both assets and pays their own ATA rent/network fee; WELP does not need to custody their private key or receive the assets into an application-controlled hot wallet.
- [ ] Show the exact on-chain DAMM v2 pool, token A/B mints, decimals, current price, reserve ratio, `getDepositQuote`/liquidity-delta calculation, maximum token A/B inputs, minimum/threshold outputs, slippage, fees, network fee and any ATA rent before the supporter's wallet approval. Do not accept a single-asset deposit as though it were both sides of a balanced LP position; an optional swap/conversion would need its own quote and wallet approval.
- [ ] Build an exact delegate `addLiquidity` transaction using the project-owned position PDA and NFT account; verify the SDK/program accepts the delegate's signer role with only `AddLiquidity` permission. The delegate contributes assets directly from their own token accounts into the project's position.
- [ ] In the same transaction if it fits the 1,232-byte transaction limit, or in a separately quoted wallet-approved transaction, have the same delegate invoke `permanentLockPosition` with only `LockPosition` permission. The locked amount must equal the intended newly added liquidity, calculated from the exact liquidity delta and current position state. If separate transactions are required, keep the permissions active only for the minimum required interval.
- [ ] After the deposit and lock are confirmed, project owner immediately calls `updateDelegatePermission` with an empty permission set (`permission: 0`) to revoke all delegate authority; read back the position's `delegatePermission = 0` and check that the delegate can no longer add or lock again. Project treasury retains the position NFT and its normal owner authority.
- [ ] Verify on-chain position state: position NFT mint/account, project owner, pool PDA, both token mints, before/after unlocked liquidity, permanent-locked liquidity, unlocked remainder exactly zero for the contributed amount, and total permanent-locked liquidity. Parse the `EvtPermanentLockPosition` event fields (`pool`, `position`, `lockLiquidityAmount`, `totalPermanentLockedLiquidity`) and reconcile them with account state.
- [ ] Keep fee claims separate. By not granting `ClaimPositionFee` or `ClaimPositionFeeToOwner`, the supporter delegate should not be able to claim the project's position fees; the project-owned NFT remains the fee-claim authority. Prove the permission behavior in tests rather than assuming NFT ownership alone controls every program instruction.
- [ ] Publish a deposit receipt: contributor wallet, project NFT owner, delegate permission mask, pool, position PDA, position NFT mint/account, token A/B amounts and values, quote source/slot, add-liquidity signature, permanent-lock signature/event, permission-revocation signature, post-transaction locked/unlocked balances and remaining project fee-claim authority.
- [ ] Devnet tests must cover: grant AddLiquidity + LockPosition; supporter funds both assets and adds; supporter permanently locks; project owner still owns the NFT; project can claim fees; supporter cannot remove liquidity or claim fees; revoke all permissions; subsequent delegate add/lock attempts fail; wrong pool, wrong position NFT, wrong mint pair, unauthorized signer, insufficient assets, stale price, excess slippage and partial/expired submission all fail safely.
- [ ] Audit delegate lifecycle edge cases: donor changes wallet, abandoned grant, multiple supporters, repeated deposits, position transfer, NFT moved to another token account, owner revokes during pending quote, one permission bit accidentally omitted, a donor trying to use a permission mask with extra privileges, and an account state read failure.
- [ ] Do not open Mainnet deposits until the exact pinned SDK/IDL, live program permissions, combined-vs-separate transaction shape, donor token account handling, lock state and revocation are independently tested. Mainnet position-fee claims should remain disabled in the WELP interface unless their separate release gate passes.

### Alternative contributor models

- [ ] Pre-graduation supporter buys are ordinary DBC trades. They add quote reserves and can move the pool toward its SDK-derived migration threshold, but the supporter receives WLP and bears market risk. Do not call these donations or locked LP deposits.
- [ ] A supporter-owned position is possible but does not count as project-owned liquidity. If this alternative is offered, clearly label that the supporter owns the position NFT and controls any future permission/withdrawal/fee operations until permanently locked.
- [ ] Project treasury/multisig can also receive donated token A and token B and perform all position instructions itself. This is a simpler fallback where delegate support on the deployed program is not confirmed, but it requires project asset custody/governance and must disclose that trade-off.

## P2 — Existing Mainnet liquidity/migration release gate

- [ ] Keep Meteora keeper eligibility for WELP's custom WSOL thresholds labelled unconfirmed until a real migrated WELP Mainnet pool is observed.
- [ ] Do not change the SDK-derived 14.617236932 SOL Blitz or 30.995538807 SOL Titan reserve thresholds merely to match the published standard 10 SOL WSOL keeper row.
- [ ] Keep WELP-managed Mainnet migration submission and integrated DAMM v2 position-fee claims disabled until implemented, reviewed and independently verified.
- [ ] Keep the completed Blitz Devnet migration and two-position lock read-back labelled as Devnet-only proof.
- [ ] Verify a real Mainnet migrated WELP pool, both configured creator/partner positions, the position NFT and permanent-lock escrow state before reporting permanent lock as Mainnet-complete.

## Product language rules

- "Optional first buy" means the input is blank by default. Blank creates only the DBC pool; a positive creator-selected amount adds one exact SDK buy into the same pool-creation transaction.
- "No WELP-set maximum" does not mean an infinite executable transfer. Wallet balance, Solana transaction and amount formats, current pool liquidity, SDK quote and execution constraints still apply.
- "Community-funded curve liquidity" means supporters make normal DBC buys and receive tokens.
- "Community-funded locked LP" means two assets are added to a distinct DAMM v2 position whose liquidity is permanently locked on-chain. Do not call it locked until the permanent-lock state is read back.
- A donor may pay transaction fees or provide assets, but the project must clearly identify who owns the position NFT, who signs add-liquidity, who signs the lock operation and who can claim fees.
