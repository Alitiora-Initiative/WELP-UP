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

### After DAMM v2 graduation: extra permanent-lock positions

- [ ] Build a verified DAMM v2 pool and position reader for migrated WELP pools before accepting funds.
- [ ] Decide whether the project receives donations in SOL, WLP, or both. An ordinary liquidity position needs both pool assets in the required ratio; a single-asset donation cannot be described as a complete LP deposit without a reviewed swap/conversion step.
- [ ] Specify the treasury/owner model: multisig or project-controlled wallet is the position owner and the only wallet allowed to authorize the position's lock operation. Do not store private keys in the browser or server.
- [ ] Evaluate the DAMM v2 raw `create_position` instruction, whose payer account is described in the SDK as "can be anyone", against the normal SDK helper `createPositionAndAddLiquidity`, which uses the position owner as payer and token-account owner. A donor-pays/project-owns path may require a custom transaction assembler or a project treasury flow; it must be validated from exact IDL and transaction tests before coding.
- [ ] Ensure both token assets are transferred into the new position by the signed owner/payer path. Derive and verify the position PDA and position NFT account.
- [ ] Permanently lock the contributed position using Meteora DAMM v2 `permanentLockPosition` (not an ordinary time lock) and read back the on-chain state. Verify that unlocked liquidity is zero and the permanent-locked amount equals the intended amount.
- [ ] Keep each supporter-funded position separate and attributable. Do not change the original creator/partner migration allocation or imply that a new donated position changes the configured 50/50 split.
- [ ] Publish a deposit receipt: contributor, project position owner, pool, position PDA, NFT, both token amounts, value/price source, transaction signature, lock instruction signature/event and post-transaction lock state.
- [ ] Define fee treatment transparently. A permanent liquidity lock does not automatically mean fees are unclaimable; verify who owns the position NFT and who can claim position fees under the deployed program.
- [ ] Add safeguards against fake pools, wrong mint pairs, wrong ratios, excess slippage, dust, failed locks, duplicate deposits, partial execution and a donor attempting to keep control of the NFT.
- [ ] Run Devnet end-to-end tests for donation -> position creation -> liquidity addition -> permanent lock -> position/NFT/escrow read-back -> fee entitlement. Repeat negative tests for wrong project owner, wrong pool, insufficient assets and a missing lock.
- [ ] Do not open Mainnet deposits until the flow is independently reviewed and a real funded Devnet test demonstrates that only the project's intended position owner controls the locked position.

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
