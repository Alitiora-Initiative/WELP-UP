# WELP-UP Mainnet Creator Launch and Community-Funded Locked LP Audit

**Audit date:** 22 December 2026  
**Repository:** Alitiora-Initiative/WELP-UP  
**Scope:** optional creator first-buy, historic Mainnet creator-launch accounting, Meteora DBC launch safety, DAMM v2 community-funded liquidity, position delegates and permanent locks.  
**Working branch:** fix/no-automatic-first-buy-20261222  
**Status:** source changes are proposed on this branch; merge, Production deployment and community deposit implementation are still pending. No new Mainnet wallet transaction, donor deposit or lock transaction is claimed by this report.

---

## 1. Executive summary

This audit corrects two product decisions that must not be mixed together.

First, a creator's first buy must be optional. The Creator Studio should not force a purchase, should not prefill a fixed amount, and should not impose an arbitrary WELP product maximum. A creator who leaves the field blank creates a Meteora Dynamic Bonding Curve pool without buying any of the new token. A creator who enters a positive SOL amount may choose to bundle that purchase atomically with pool creation through Meteora's SDK. The amount is then quoted, simulated and shown in the wallet approval screen together with the minimum token output, slippage, rent, platform fees and network fee. The field is blank by default. The historical 0.000123 SOL purchase made during the first WLP launch is a record of what was selected for that one launch; it is not a requirement, minimum or default for the next creator.

Second, the platform should explore community-funded liquidity that ends up permanently locked. There are two distinct places where support can enter the system. Before graduation, supporters can make ordinary DBC buys. Those buys add quote liquidity to the curve and can move the pool toward its SDK-derived graduation threshold, but the supporter receives tokens. That is trading, not a direct LP donation. After graduation, a supporter can potentially add both assets to a separate DAMM v2 position and have that position's liquidity permanently locked. That is the direct route to increase the project's aggregate locked LP.

The most promising implementation discovered in the current Meteora DAMM v2 SDK is a permissioned position-delegate workflow. The project keeps the position NFT and remains the position owner. It temporarily grants a supporter only the AddLiquidity and LockPosition permissions. The supporter uses their own token accounts and signs the deposit and lock operations. The project can then revoke the delegate permission. This is preferable to making supporters send assets to a WELP hot wallet or asking them to transfer the position NFT to the project. Meteora's SDK changelog and test suite document this delegate feature, including successful delegated liquidity addition, delegated permanent locking, rejection of an unauthorized signer, and rejection after revocation. This is strong design evidence, but it is not yet a WELP implementation or a Mainnet certification.

The working branch therefore has three deliverables: an optional first-buy flow; a strict RPC transaction policy that accepts only the exact no-buy or optional-buy launch messages; and an explicit project backlog for the delegated community-liquidity feature. The 18 December Mainnet receipt is preserved and reconciled as real spending. The existing partner Blitz and Titan configuration accounts, fee-claim restrictions, DBC trading boundaries and DAMM v2 migration caveats remain separate features and must not be casually changed as part of this work.

The present release boundary matters. The branch is not yet merged to main, has not passed the final review and CI round, and is not the Production release served by welpup.fun. The report does not instruct anyone to sign a new Mainnet transaction. It recommends Devnet testing and independent security review before any community deposit is accepted.

## 2. What this audit covers and what it does not

The audit covers the Creator Studio's pool-creation economics and the proposed liquidity-funding model after DAMM v2 graduation. It checks product language against the current DBC SDK transaction methods, the existing WELP cost-quote architecture, the Mainnet creator receipt recorded on 18 December 2026, and Meteora's DAMM v2 position-delegate primitives.

This is not a chain-wide audit of every WELP feature or every Meteora deployment. WELP does not deploy a custom Rust program for this launchpad; the product uses Meteora DBC and DAMM v2 protocol instructions. Therefore, a correct WELP UI is not enough. The final signed transaction must be the intended SDK transaction, the program on the selected cluster must be the expected program, and account state must be read back after confirmation.

This is also not a promise that all the proposed features are live. Source code on a review branch is not a merged release. A GitHub Actions build is not a Mainnet transaction. A Mainnet transaction is not proof that all wallets or device types work. A configured 50/50 permanent-lock allocation is not proof that a migrated pool's real position NFTs and escrow accounts contain those amounts. A donor-liquidity idea is not a working donation product until the exact ownership, signer, asset-transfer and lock flow has been tested.

The audit does not recommend changing the Blitz or Titan quote-reserve thresholds. It does not recommend reinitializing the shared partner configs. It does not recommend enabling WELP-managed DAMM v2 migration submission, graduated-pool swaps, global partner claims or post-migration position-fee claims. Those are independent capabilities with their own release gates.

## 3. Correct creator launch decision: the first buy is optional

The Creator Studio must offer two valid paths.

**Path A — pool only.** The creator leaves the first-buy amount empty. WELP builds the standard Meteora DBC pool initialization transaction with no DBC swap instruction appended. The creator pays only the actual creation expenses shown by the live quote: new account rent, the WELP pool-creation fee, Metaplex metadata protocol fee where applicable, and the exact network fee. No creator buy capital is collected. There is no buyer token account and no temporary wrapped-SOL account for an initial purchase because no purchase occurs in this transaction.

**Path B — pool plus optional first buy.** The creator enters a positive SOL amount. WELP asks the pinned Meteora SDK for an ExactIn quote, calculates the minimum token output using the chosen slippage bound, and builds the SDK's atomic pool-plus-first-buy message. The UI shows the entered SOL, exact lamports, minimum token output, price impact where available, maximum slippage, rent for every created account, the WELP fee, Metaplex fee and exact network fee. The creator then reviews and signs that exact message. If the quote becomes stale or the creator changes the amount, the form must discard the old draft and prepare a new quote.

The field must start blank. A previous form default of 0.005 SOL should not continue to appear as a current default in UI copy, public docs, examples presented as present costs, or status text. Historical examples that use 0.005 SOL can remain in dated records, but they must be labelled as examples from the earlier form.

The absence of an initial buy must not block pool creation, metadata publishing, authority revocation or directory indexing. A token launch is the creation of the mint and DBC pool. Buying that token is a separate market decision. The optional purchase remains useful for a creator who wants to become the first buyer, but it is not a mandatory liquidity deposit or a platform revenue mechanism.

The product should not describe the two choices as different tiers. They are different funding choices for the same launch profile. The creator selects Blitz or Titan, chooses token supply and decimals where supported, sets the anti-sniper schedule, publishes metadata, and then selects whether to make an initial purchase. The profile economics remain the same regardless of whether the initial buy field is blank or positive.

## 4. "No WELP-set limit" does not mean a mathematically infinite transaction

The product requirement is that WELP must not impose an arbitrary first-buy cap, fixed preset maximum or forced amount. The amount field should allow the user to enter a positive amount without an application-specific maximum. It should not silently clamp the amount or replace it with a recommended amount.

That does not remove the limits that exist outside the WELP product policy. Solana transaction instructions and serialized transaction size are finite. Meteora's instruction amount fields use finite integer representations such as u64. A wallet cannot spend more SOL than its available balance after rent and network costs. The pool quote can reject an amount that is not executable at the current reserves. Slippage protection may reject a transaction if the curve price moves. The number-handling and quote-reconciliation code must also represent lamports exactly; JavaScript Number cannot represent every integer above Number.MAX_SAFE_INTEGER.

The current quote pipeline uses safe-integer checks for the numerical cost breakdown. This is a technical exactness guard, not a WELP marketing cap. At nine decimal places, Number.MAX_SAFE_INTEGER lamports corresponds to 9,007,199.254740991 SOL. A normal wallet balance and the network's total circulating SOL are far below that display boundary. Nevertheless, the report should disclose the implementation boundary instead of saying there are literally no limits anywhere.

The user-facing wording should be: "No WELP-set first-buy maximum. Your chosen amount must still fit your wallet balance and the exact Solana/Meteora transaction quote. WELP shows the complete debit and minimum token output before you sign." The wording should not say "unlimited first buy" without that qualification.

The input should reject negative amounts, malformed decimals, scientific notation if the parser does not explicitly support it, non-finite numbers, more than nine SOL decimals and values that overflow the SDK's integer type. Blank is the only representation of "no buy". If a user enters zero, the UI should either treat it as blank or clearly reject it as a non-positive amount. It should not construct a zero-value swap.

Every accepted amount must be passed through the same exact builder used for the wallet transaction. WELP should never show a rough quote made with one rounding method and submit another. The wallet balance check must include permanent rent, temporary rent, fee payments, network fee and any expected refunds. Any temporary wrapped-SOL account must be handled precisely and only treated as refundable where the built transaction actually closes it.

A larger amount may also create a more serious price impact. The amount that the wallet can technically sign is not necessarily an amount that makes economic sense for the creator. WELP should show price impact and minimum output when available, and it should avoid marketing the biggest amount as the best amount. The user decides the purchase after seeing the quote.

## 5. Why the minimum-fee first-swap exception remains available

The DBC configuration setting enableFirstSwapWithMinFee is not a universal discount for the first community member to trade. In the Meteora SDK, the special treatment is passed into the swap builder when a first buy is appended to the pool-initialization transaction. The ordinary createPool method builds pool initialization without appending a swap. The createPoolWithFirstBuy method is the helper that adds the first buy. The exception is tied to that transaction shape.

WELP can therefore keep the setting enabled in the creator-owned PoolConfig so the creator can choose the optional atomic purchase. If the creator leaves the amount blank, the builder calls createPool and there is no first swap to receive the exception. If the creator enters a positive amount, the builder calls createPoolWithFirstBuy and the eligible bundled swap uses the exception. Subsequent swaps are still normal DBC buys or sells, with the pool's anti-sniper scheduler applied.

This choice is preferable to turning the exception off globally, because it supports the creator's optional bundle without changing how future traders are charged. It is also preferable to making every first buyer eligible, because a later standalone trade is not the first swap in the pool-initialization transaction.

The UI must explain that distinction. A creator who selects a bundled first buy should see that the exception applies only to that one bundled swap. A creator who launches without buying should see that the first later buyer enters the ordinary fee schedule. The product must not imply that the first market buyer always receives a special low fee.

The DBC anti-sniper schedule is timestamp-based. The current WELP profile design starts at 99%, supports 1–5 minute durations, linear or exponential decay and a creator-selected terminal-fee cap from 1% to 15%, with the actual SDK-derived ending fee checked against the selected cap. A no-buy launch does not delay the timer until someone buys. The schedule starts from the configured activation behavior; it is not supposed to wait for trading volume. Exact activation semantics must be read from the config and verified in the pool state.

## 6. Historic WLP Mainnet launch: preserve the actual spend

The first WELP creator launch recorded on Mainnet must be treated as a real, completed transaction, not as an old simulation. The historical receipt is dated 18 December 2026 and is associated with the token Welpup.fun (WLP), mint HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj, DBC pool Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ, creator PoolConfig BuAnjJuYtZxxEgCdZDnVf94CxKi93m4bWKJpYtHYV3Nu and transaction signature 2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE.

The wallet receipt records 133.996229 WLP received. The selected bundled purchase amount was 0.000123 SOL. The actual net wallet debit was 0.0262512 SOL. The itemized sum is:

| Item | Actual debit |
|---|---:|
| Account rent in the creator launch | 0.0061182 SOL |
| WELP pool-creation fee | 0.0100000 SOL |
| Metaplex metadata protocol fee | 0.0100000 SOL |
| Creator-selected first buy | 0.0001230 SOL |
| Network fee | 0.0000100 SOL |
| **Total actual net debit** | **0.0262512 SOL** |

The equality is exact at the lamport granularity shown in the receipt. This is the total that the project should use when describing that transaction. It should not be re-labelled as "simulated", "not paid" or "an old quote that you did not spend". It was spent by the wallet in that Mainnet launch.

The 0.000123 SOL purchase was a selected market buy. It is not part of the 0.01 SOL WELP fee. It is not account rent. It is not the Metaplex charge. It is not a future minimum. A future creator can select no purchase at all. A future creator can select another positive amount. The exact quote decides the actual debit.

The 18 December transaction proves that one real-device creator launch and optional atomic first buy completed with the wallet used for that transaction. It does not prove every device or wallet connector works. It does not prove all standalone buy or sell flows are complete. It is still valid evidence and must remain in status APIs, documentation and the historical receipt ledger.

A historical receipt should not be rewritten simply because the product changes. The code and documentation should add new fields for current policy rather than trying to mutate the old transaction. This means the API can state that the first buy is optional for future launches while also reporting that a historical launch did include a 0.000123 SOL purchase.

## 7. Reconcile the cost quote before asking the wallet to sign

The existing quoteSolanaTransactionCosts pipeline is designed to simulate the exact message before approval. It obtains the compiled message fee with getFeeForMessage, records pre- and post-simulation lamport balances, enumerates accounts created by the transaction, fetches rent-exemption minima by data size and reconciles the payer's net debit with known fees, rents, charges and refunds. If the RPC does not return required account states or the arithmetic does not reconcile, the flow must fail closed and not open a wallet request.

That pipeline must handle both launch shapes.

For the pool-only message, cost hints include the new SPL mint, Metaplex metadata account, DBC pool account, base-token vault and quote-token vault. The message has no buyer ATA and no temporary wrapped-SOL account. The only extra charges are the WELP 0.01 SOL pool fee and Metaplex metadata protocol fee, plus the exact network fee and account rent.

For the bundled optional-buy message, the hints additionally include the creator's token account and the temporary wrapped-SOL account where applicable. The optional buy amount is an extra charge. Temporary-account rent must be reconciled against the account close instruction and actual refund, not double-counted as permanent spend. The minimum token output must match the quote used to build the swap instruction. If a later builder change alters the instruction order or amount, the server validator and cost tests must be updated together.

The cost table should make each category understandable. Rent is funding for a new on-chain account and may only be recovered if the corresponding account can later be closed under protocol rules. The WELP 0.01 SOL pool fee is a non-rent charge, split 0.009 SOL partner and 0.001 SOL Meteora under the existing fee configuration. The Metaplex 0.01 SOL metadata fee is a separate protocol charge for standard SPL metadata. Network fees are paid to Solana validators. An optional first buy is market capital and is converted into token output according to the pool quote. It is not a WELP revenue line.

The UI should also show the quote's commitment, simulation slot, wallet balance, funding gap, temporary rent, refunds and total net debit. If the wallet lacks funds, WELP should show the gap and not request a signature. A quote is not approval; it is a preview of the exact message. The wallet must still display the transaction and the user must inspect and approve it.

Past fixed rent examples must not be shown as a current approval quote. The live wallet transaction quote is the source of truth. This distinction is especially important after the account set changes due to optional first-buy mode.

## 8. Strict creator RPC policy for the two paths

The creator launch relay is a narrow wallet-signed RPC route, not a general-purpose transaction endpoint. It should continue accepting only the explicit read and simulation methods needed by the creator flow and one tightly constrained write method carrying a fully signed legacy transaction. It should reject arbitrary instructions, arbitrary program calls, account writes, raw send methods, airdrop methods, priority-fee instructions and unknown transaction shapes.

The RPC transaction validator must distinguish three permitted transaction classes:

1. Creator PoolConfig initialization: fixed compute-unit limit followed by the exact DBC create_config2 instruction, with the expected creator, WELP fee claimer, WSOL mint and temporary config account signers/writable accounts.
2. Pool-only creator launch: fixed compute-unit limit plus exactly one DBC pool-initialization instruction. It checks the creator, selected config, derived pool PDA, vault PDAs, Metaplex metadata PDA, token programs and exact compiled signer/writable accounts. It rejects every swap instruction, associated token account creation, wrapped-SOL transfer, sync or close instruction.
3. Optional atomic pool-plus-first-buy: the exact SDK instruction sequence that initializes the SPL token DBC pool, creates the creator's token and wrapped-SOL accounts when required, transfers the selected SOL into the temporary wrapped-SOL account, syncs it, performs one DBC swap with the quoted input and minimum output, and closes the temporary account. It must validate each account, amount, helper instruction and order exactly. The pool and swap must be associated with the same creator, config, mint, pool and vaults.

The no-buy validator must not be widened to accept arbitrary swaps. The optional-buy validator must not be widened to accept extra transfers. Both must compare compiled transaction-wide signer and writable sets, because Solana merges account privileges across the transaction before execution. Validating only per-instruction flags is not enough.

Broadcast and simulation must use the same policy. Simulation should be the exact transaction being sent to the wallet. Broadcast should verify the wallet returned the signed reviewed transaction, all required signers signed correctly, the configured Mainnet origin and network match, preflight is enabled and retries are bounded. When an RPC response is uncertain, inspect the exact signature before retrying. Never silently create a duplicate pool because a request timed out.

## 9. The community funding question: what exactly can a supporter fund?

The wording "fund the LP" can mean three different things. They are not interchangeable.

**A. Buy the token on the DBC curve before graduation.** The supporter pays SOL and receives WLP. The pool's quote reserve and curve state change. More quote reserve can move the pool closer to its migration threshold. The supporter is a token holder. This is an ordinary trade, not a donation to WELP and not a direct permanent LP deposit. The supporter can later sell their tokens under the normal DBC rules, so this is not automatically locked capital.

**B. Add liquidity to DAMM v2 after graduation.** The supporter contributes both assets in the pool's required ratio into a DAMM v2 position. That increases the pool's liquidity and can increase the total amount of permanent-locked liquidity if the position is then permanently locked. A single SOL transfer is not sufficient to create balanced LP by itself unless the product separately converts it into the required pair, and that conversion must have its own quote, price impact, slippage and wallet approval.

**C. Donate assets to a project treasury, which then creates and locks a position.** The supporter sends or otherwise contributes both pool assets to a treasury controlled by WELP or its governance multisig. The treasury then creates or funds a position and permanently locks it. This route is conceptually simple, but it places donated assets under project custody and governance before the LP transaction. It needs explicit custody disclosures, asset accounting and secure treasury operations.

The supporter-owned-position path is another alternative: a supporter creates and owns their own position NFT, adds liquidity and locks it. This can increase the pool's total locked liquidity, but it is not project-owned LP. The supporter remains the NFT owner and the position's fee/permission authority subject to the lock and program rules. WELP should not report that as a project-owned deposit.

For WELP's stated objective—supporters fund extra liquidity that increases project locked LP while the project remains the owner—the delegate model in the next section is the most promising design.

## 10. Before graduation: community buys strengthen the curve, but are not LP deposits

A verified DBC pool holds a curve reserve and tracks the progress needed for graduation. A supporter can connect a wallet, open the verified pool and make a normal buy. The quote shows the SOL input, expected WLP output, minimum output, slippage and DBC fee. The trade is signed by the supporter. The supporter receives tokens and has market risk.

These buys can contribute quote-side liquidity toward graduation. They do not transfer ownership to the WELP project. They do not grant the project the supporter's tokens. They do not automatically turn the supporter into a liquidity provider with a DAMM position. The token received is not a receipt for permanent LP ownership.

When the pool reaches the migration threshold, the DBC config determines the configured migration destination and allocation rules. WELP's current shared profiles encode a 50% partner and 50% creator permanent-lock allocation target with zero unlocked and zero vesting allocation. That is a property of the migration configuration. It does not prove that a Mainnet migration has occurred, and it does not automatically apply to a later donor-created DAMM position.

The product should show curve progress using the SDK-derived quote-reserve threshold and verified live pool reserves. It should never convert the threshold into a mandatory WELP fee or a donation request. The Blitz threshold is 14.617236932 SOL and Titan is 30.995538807 SOL under the current immutable profiles. Those values are not the same thing as their 35 SOL and 85 SOL graduation FDV targets. Do not change those thresholds just to make an external keeper's standard 10 SOL WSOL rule appear to match; the threshold values are derived from the selected curve economics.

If WELP adds a "Support this launch" button before graduation, the button must describe a trade: "Buy WLP on the verified DBC curve". The user should see the same buy quote, minimum output, slippage, DBC fee, network fee and wallet approval that the trade page uses. A donation claim must not be made.

## 11. After graduation: a distinct DAMM v2 position is the clean route to extra locked LP

After graduation, the DBC pool is expected to migrate to DAMM v2 under the configured destination. The original positions created by the configured migration allocation are separate from additional positions a supporter may fund later. If a donor-funded position is created in the graduated DAMM v2 pool and permanently locked, it adds to the pool's aggregate permanent-lock balance. It does not rewrite the original migration's 50/50 partner/creator allocation or change who owns those original position NFTs.

A DAMM v2 position is represented by a Token-2022 position NFT and a position account. The position stores liquidity-related state, fees, rewards and lock information. The NFT is the practical ownership control. The owner can manage the position according to the program's rules, while the permanent-lock field prevents the locked liquidity from being withdrawn through the normal unlock/removal path. The position can still have fee entitlements; a permanent lock should not be described as "fees permanently burned" unless the protocol's fee authority rules prove that.

The project should create a separate position for each support deposit or for a group of support deposits that share a clearly explained accounting record. A separate position gives WELP a clean position PDA, NFT, liquidity amount, delegate permission state and lock event to show to supporters. It also avoids suggesting that a supporter donation changes the creator/partner initial migration allocation. If several donors fund one project position, the platform must decide how to account for each contribution fairly. A separate position per contribution is easiest to audit but creates more NFT accounts, position accounts and rent costs.

A project-owned DAMM v2 position should be controlled by a treasury or multisig rather than a single application server. WELP should never store a private key in browser-visible variables or hold donor signing credentials. The project owner authorizes a limited delegate; the supporter signs their own asset movement. The project should keep the position NFT in a project-owned Token-2022 associated account and should retain the ability to claim position fees if the project is intended to receive those fees.

## 12. Meteora's position-delegate feature: the important new finding

The current DAMM v2 SDK includes PositionDelegatePermission values and an updateDelegatePermission method. The permissions are individual bit positions:

| Permission | Enum value | Bit in mask |
|---|---:|---:|
| AddLiquidity | 0 | 1 |
| RemoveLiquidity | 1 | 2 |
| RemoveLiquidityToOwner | 2 | 4 |
| ClaimPositionFee | 3 | 8 |
| ClaimPositionFeeToOwner | 4 | 16 |
| ClaimReward | 5 | 32 |
| ClaimRewardToOwner | 6 | 64 |
| LockPosition | 7 | 128 |

The SDK's encodeDelegatePermissions function combines a list by bitwise OR. The minimum mask that allows a supporter to contribute assets and permanently lock them is 1 OR 128 = **129**. This is the narrow combination WELP should test first. The project should not grant RemoveLiquidity, ClaimPositionFee, ClaimPositionFeeToOwner, ClaimReward or ClaimRewardToOwner by default.

The SDK's updateDelegatePermission helper builds two instructions together: an SPL Token-2022 approve instruction that registers the delegate on the position NFT token account with amount zero, and the DAMM v2 update_delegate_permission instruction that writes the on-chain permission bitmask. The SDK documentation says that passing permission zero clears the permission set. The official SDK test checks that the NFT token account's delegate field is set and that the position account's delegatePermission equals the encoded bitmask. It also tests moving the NFT to a different token account and updating the permission there. WELP should verify the token account that actually holds the project's NFT before granting.

The reason this feature is relevant is the signer change in the DAMM v2 SDK. The v1.4.4 changelog says the signer account for position instructions such as addLiquidity, removeLiquidity, fee claims, rewards, locking and permanent locking was renamed from owner to signer so a delegate can sign. The SDK's addLiquidity helper creates or finds the token A and token B accounts for the signer passed as owner, uses that signer as payer and token-account owner, and passes the project position NFT account as the position control account. This lets a supporter pay their own ATA rent, supply their own token A and B balances, and sign the add-liquidity operation while the position NFT remains in the project's account.

The SDK's own delegate test creates a position owned by a user, grants the delegate only AddLiquidity, funds the delegate with both token assets, then calls addLiquidity using the delegate signer. The test verifies that the position's unlocked liquidity increases. Another test grants the delegate only LockPosition, calls permanentLockPosition as the delegate and verifies that permanent locked liquidity becomes positive and unlocked liquidity becomes zero. Another test verifies an unauthorized signer is rejected. Another test grants AddLiquidity, performs a deposit, revokes by submitting an empty permission list, checks delegatePermission is zero and confirms that further delegated liquidity addition fails with the expected invalid-permission error. Those are strong protocol-SDK tests. They are not a WELP production test and do not prove the Mainnet deployment WELP intends to use has been checked with the pinned SDK.

This feature creates a possible donor experience without sending assets into a WELP application hot wallet. WELP creates and owns the position NFT. WELP grants a supporter a restricted role. The supporter funds the position from their own wallet and signs the add-liquidity and lock transactions. WELP then revokes the grant. The project still owns the position and can claim its fees if the owner fee-claim path is used. The donor does not own the position NFT and does not receive the project's permanent LP position. The app must make that clear before any wallet approval.

## 13. Proposed donor-funded locked-LP transaction sequence

The proposed workflow is deliberately explicit. It is not "send SOL to this address". It is a sequence of ordinary DAMM v2 instructions and wallet approvals.

**Step 1 — verify the graduated pool.** WELP queries the actual Mainnet DAMM v2 pool address, token A and token B mints, token programs, vaults, current sqrt price, price range, fee mode, liquidity and position state. It rejects a pool that does not correspond to a verified WELP DBC migration. It checks that the position destination program is the intended DAMM v2 program and that the existing locked positions are read correctly.

**Step 2 — create a project-owned position.** The project treasury/multisig creates a new position NFT. The create_position instruction separates the position owner from the payer; its IDL describes the payer as an account that can be anyone. WELP can have the project wallet own the position while a separate sponsor pays the account creation rent, provided the exact instruction and required signatures are built and tested. The simplest fallback is for the project to pay the rent itself. The resulting position PDA and position NFT must be read back, and the NFT must be held in the project's Token-2022 account.

**Step 3 — quote the deposit before delegation.** WELP calculates the liquidity delta from current pool state and proposed maximum token A/B input amounts. It shows each token amount, token decimals, current price, quote slot, slippage thresholds, account rent, network fee and any token-transfer or program-specific charges. The supporter must have both assets available. A donation of only SOL does not equal an LP deposit for a WLP/SOL pair. If WELP wants to accept one asset, it must obtain a separate swap quote and get separate wallet approval for conversion before adding liquidity.

**Step 4 — grant narrow permissions.** The project's NFT owner signs updateDelegatePermission for the specific contributor wallet and the specific position NFT account. The permission mask is 129: AddLiquidity plus LockPosition. WELP must not add any permission for fee claims or liquidity removal. The transaction both approves the delegate on the Token-2022 NFT account and writes the permission bitmask. The UI should display the exact delegate wallet, the mask's human-readable permission names, the position PDA and the fact that this is temporary authority.

**Step 5 — donor adds liquidity.** The contributor signs the DAMM v2 addLiquidity transaction with their own wallet as the signer. The SDK helper prepares the contributor's token A and token B associated accounts and uses the contributor as payer and account owner. The add-liquidity instruction targets the project's position PDA and NFT account. WELP checks the quote against current state, verifies the token amounts and instruction accounts, simulates the exact message and asks the supporter to approve. The supporter's assets move from their own token accounts into the pool vaults as liquidity for the project's position.

**Step 6 — contributor or project permanently locks.** The delegate with LockPosition permission signs permanentLockPosition for the project's position, specifying the intended amount of unlocked liquidity. The call must use the exact amount generated by the immediately preceding deposit. If the add and lock transactions are separate, the permission should be revoked promptly after the lock confirms. If a combined message is small enough and the SDK/program supports atomic sequencing, WELP may combine add and lock. Do not assume the combined message fits the 1,232-byte legacy Solana transaction limit; build, simulate and measure the exact message first.

**Step 7 — revoke delegate.** The project NFT owner signs another updateDelegatePermission with an empty permission set (mask 0). WELP verifies the account's delegate permissions are now zero and checks that future calls by the former supporter fail. Revocation is part of the donor receipt, not an optional cleanup step. A donor should not retain a permission that is no longer needed.

**Step 8 — verify the permanent lock.** WELP reads the Position account, NFT token account, pool state and relevant transaction logs. It verifies that the project's treasury remains the NFT owner, permanentLockedLiquidity increased by the expected amount, unlockedLiquidity is zero for the contributed amount, and the position points to the expected pool. It parses EvtPermanentLockPosition, which reports the pool, position, lockLiquidityAmount and totalPermanentLockedLiquidity. The event and the current account state must reconcile.

**Step 9 — issue the deposit receipt.** The receipt lists contributor, project position owner, delegate wallet, permission mask, grant transaction, add-liquidity transaction, permanent-lock transaction, revoke transaction, pool, position PDA, position NFT mint/account, token A and B amounts, quote source and slot, resulting permanent-lock amount, unlocked remainder and the project's fee ownership. It must not suggest that the contributor owns the project NFT or can withdraw liquidity.

## 14. How the donor model protects project ownership

The important control is that the supporter never receives the position NFT. The NFT remains in the project's Token-2022 account. The supporter is not a co-owner. They are a temporary delegate with the exact permissions necessary to add assets and lock them.

In the proposed 129 permission mask, the delegate has bit 0 (AddLiquidity) and bit 7 (LockPosition). They do not have bit 1 (RemoveLiquidity), bit 2 (RemoveLiquidityToOwner), bit 3 (ClaimPositionFee), bit 4 (ClaimPositionFeeToOwner), bit 5 (ClaimReward) or bit 6 (ClaimRewardToOwner). This is a least-privilege arrangement. It should not be broadened just because the SDK can encode more permission combinations.

The project can claim position fees through the owner path, subject to how the deployed program implements its owner/receiver semantics. That exact behavior must be verified with the position NFT held by the project and with no fee-claim permission granted to the delegate. It is not enough to assume that any permission omitted from the mask is unavailable; the test must actually attempt the unauthorized operation and expect the program to reject it.

Revocation is equally important. Meteora's SDK helper includes an empty permission set as the revoke path. The official tests check that the delegate's position lookup no longer returns the position after revocation and that a subsequent add-liquidity transaction fails with an invalid-permission error. WELP should reproduce the same logic on Devnet using its own account and wallet adapters. The project should store only non-secret state needed to display outstanding grants and should never store the supporter private key.

The delegate design does not make the donation risk-free. The supporter must still verify the pool address, token mints, current prices, amounts and permissions. If the supporter signs a bad amount or a position in a fake pool, the transaction may be irreversible. WELP must independently verify the exact DBC migration and DAMM v2 pool state, then show all fields before signature. The project must also protect its own treasury owner and position NFT account. A compromised project owner could grant a more powerful delegate or transfer the NFT. The owner wallet should therefore be a multisig or a strongly controlled governance account where practical.

## 15. Why two assets are required and how the quote should work

A DAMM v2 LP position is based on the pool's two assets and the pool's pricing/liquidity model. For a WLP/WSOL pair, the contributor usually needs both WLP and SOL/WSOL in an amount consistent with the current position price and pool parameters. An arbitrary amount of only SOL may be insufficient to create the position or may not produce the intended liquidity delta. A deposit of only WLP has the same problem in reverse.

The quote engine should use the current DAMM v2 pool state and SDK helper functions. It should calculate the liquidity delta from the maximum amounts of token A and token B, current sqrt price, min/max price range and fee collection mode. It should state the required amount of each asset, the maximum token amounts accepted, the threshold amounts for slippage protection, the quote slot and the valid time window. The wallet approval screen should display the raw units and human-readable decimal values. It should not describe a one-sided input as an LP deposit unless a reviewed one-sided deposit instruction or conversion flow actually supports it.

A one-asset donation route can be built separately if WELP wants it. It would have to swap part of the donation into the other asset using a fresh executable quote, account for fees, price impact and slippage, then build the DAMM v2 liquidity addition. That is multiple operations. They can be bundled only if the router instructions, DAMM v2 instructions, signers, account sets and transaction byte size all pass review. Otherwise, the user needs two explicit approvals and must see the exact effect of the first swap before signing the second deposit.

The quote should never hide that the supporter is spending real assets at the current market price. A donation may be economically valuable to the project, but the contributor could still be buying at a high price or providing a token pair with a different value than expected. If WELP wants to accept donations as a project contribution, the receipt should state the token amounts, a market value reference and its timestamp. The authoritative wallet movement is still the token amount and the confirmed transaction signature. A USD or KES estimate is informational and should not replace the token units in the wallet approval.

## 16. What "locked LP increases" actually means

The original DBC migration config encodes a 50% partner and 50% creator allocation target for the configured migrated positions. Additional donor-funded liquidity after graduation should be represented as one or more new DAMM v2 positions. These new positions can increase the total permanent-locked liquidity for the pool. They do not retroactively change the initial migration percentages or add assets to the original partner and creator position NFTs.

For example, if a migrated pool has two original positions from the configured split and a supporter contributes an additional position with a separately recorded amount, the pool has more locked liquidity in aggregate. The supporter contribution is not another 50/50 allocation unless the project deliberately creates and funds two separate positions with that split. The report should say "additional project-owned permanently locked liquidity" rather than "increases the creator's 50% share" or "changes the original 50/50 split".

Permanent lock is not the same as a time-based lock, vesting schedule, locked wallet transfer or burn of the LP NFT. The project should read the actual DAMM v2 Position state and confirm the permanent-locked amount. It should also confirm the unlocked amount. If there are vesting sub-positions or inner positions, those fields must be read separately; a single aggregate number might not prove that every part is locked. The emitted permanent-lock event includes lockLiquidityAmount and totalPermanentLockedLiquidity. The event is useful evidence, but it must be reconciled with the actual account state after the transaction.

A permanently locked position can still earn trading fees depending on its fee claim rights and the DAMM v2 program semantics. In the proposed model, the project retains the NFT and the supporter is not granted ClaimPositionFee. WELP must test that the project can claim the intended fees after the delegate has been revoked and that the contributor cannot claim them. Do not state that the fee stream is burned unless the on-chain fee receiver state proves it.

## 17. Security risks and controls for a donation feature

**Wrong pool or fake mint pair.** Only accept a pool verified as a real migrated WELP DAMM v2 pool with the expected DBC mint and quote mint. Read the DBC pool, migration destination and DAMM v2 pool state from Mainnet. Reject any donor-provided arbitrary pool address.

**Position NFT not owned by the project.** Before delegate grant, verify the Token-2022 NFT mint, NFT account owner, token balance of exactly one, position account address and pool association. The project owner must match the intended treasury/multisig address. A donor-owned position is not the project position.

**Too much authority granted.** The grant flow must use the exact encoded permission list of AddLiquidity plus LockPosition. It should reject any permissions beyond mask 129 by default. A user must never be able to craft a UI request that broadens a delegate's rights without a new explicit project-owner approval. Fee claim and removal rights must remain absent.

**Delegate remains active.** If a deposit is successfully added but the lock fails or times out, the project must not silently leave broad permissions active indefinitely. It should display the pending lock state, give a safe recovery action and have the project owner revoke or retry only after inspecting the exact signature. A permission grant should expire operationally through a controlled time window and be revoked once the deposit is complete.

**Stale quote.** Liquidity and price change. WELP must simulate against a recent slot, use maximum input amounts and token amount thresholds, and reject a quote that exceeds its slippage bound. The supporter must not sign a transaction built from a stale displayed price.

**Single-asset donation confusion.** Both assets are required for the standard liquidity addition. If one asset is accepted, the app must show the swap into the other asset as a separate leg. Do not silently bridge or swap on behalf of the supporter.

**Token account rent and wrapping.** If one asset is native SOL, the SDK may create a WSOL account, wrap funds and close it. The cost quote must distinguish temporary rent from permanent account rent and reconcile the refund. The supporter pays their own fees and rent; the project should not claim an arbitrary amount as a "donation fee".

**Event/account mismatch.** Parse the permanent-lock event and compare it with the Position account after confirmation. If the event says a lock occurred but the account read-back is unavailable, show the signature and pending verification state. Do not call it complete until both are read.

**Unauthorized fee claim.** Attempt fee-claim transactions as the supporter delegate and verify failure when the mask omits the fee-claim permission. Then verify that the project NFT owner can perform its permitted fee claim. The intended fee destination must be checked from the actual instruction and account changes.

**Position transfer.** The project should not transfer the NFT to the supporter. If the NFT is moved between the project's own Token-2022 accounts, re-read the new account address and permission state. The grant should be associated with the NFT's actual current token account.

**Wrong lock amount.** The lock instruction should target the exact new liquidity delta intended for the deposit, not an arbitrary number supplied by the frontend. Read the pre-deposit unlockedLiquidity, calculate the delta, then build the lock amount. After the instruction, verify unlocked liquidity fell to the intended remainder and permanent locked liquidity increased.

**Replay and duplicate donation.** A timeout does not mean that the transfer failed. The app must check the exact signature and current position state before allowing retry. Deposit receipts should have unique signature references and should not count one transaction twice.

**RPC or indexer disagreement.** If the RPC does not return position state or account ownership, fail closed. WELP must not rely on an image, project database row or cached status text to claim that LP is locked. On-chain account state is the source of truth.

## 18. Fee and revenue treatment

A donor-funded permanent-lock position is not automatically a WELP revenue event. The project's fee revenue comes from the configured WELP pool-creation mechanism and trading-fee claim rights, subject to each fee path's rules. Donor funds should be accounted for separately from the 0.01 SOL WELP launch fee and from DBC trading fees.

The donor receipt should distinguish: the amount of each token contributed; any swap fees if a one-sided contribution is converted; pool fees; network fees; rent for token accounts or position accounts; liquidity delta; permanent-lock liquidity amount; any fee accruals; and the current fee claimant. If the project's position accrues DAMM v2 trading fees and the project claims them, that claim should be reflected in a separate fee ledger. If the program distributes fees to the position NFT owner, WELP should not book those fees as partner or creator DBC trading fees. Those are different mechanisms.

The donor's donation value also needs careful presentation. If WLP is volatile or illiquid, a USD or KES estimate based on an external price should be labelled indicative and timestamped. The authoritative wallet movement is still the token amount and the confirmed transaction signature. A donor should never have to rely on a dashboard's USD conversion to understand what they signed.

## 19. Devnet test plan for the delegate model

The first test should use a clean DAMM v2 pool and two funded wallets: a project-owner wallet and a separate contributor/delegate wallet. The project owner creates a position NFT and confirms that the token account holds exactly one NFT. The supporter is funded with both token A and token B, but does not own the position NFT.

The project grants the supporter exactly AddLiquidity and LockPosition. The test reads the Position account and confirms permission mask 129 and reads the NFT account to confirm the approved delegate. The supporter then adds liquidity with their own signer. The SDK's delegate test demonstrates this pattern: the delegate has their own token balances and calls addLiquidity while targeting the owner's position NFT. WELP should reproduce the same logic using the exact SDK version it pins.

The supporter next invokes permanentLockPosition with LockPosition permission. The test verifies permanentLockedLiquidity increases and unlockedLiquidity becomes zero for the contributed amount. It then revokes the delegate by submitting an empty permission list from the project owner. The test reads delegatePermission equals zero and verifies that the delegate can no longer add liquidity or permanently lock again.

The tests must also demonstrate that the delegate cannot claim position fees when ClaimPositionFee is not granted and cannot remove liquidity when RemoveLiquidity is not granted. The project owner should still be able to claim fees under its owner rights. If fee claims are not implemented in WELP, use SDK/program-level test transactions to prove the authority boundary and keep the public WELP feature switch disabled.

Negative tests should cover:
- An unauthorized wallet tries to add liquidity before any grant.
- A granted delegate tries to remove liquidity with only AddLiquidity plus LockPosition.
- A delegate tries to claim fees with no fee-claim permission.
- A delegate uses an invalid permission bitmask or adds extra rights.
- Project owner revokes permissions before the donor's transaction is signed.
- Donor tries to use a different position NFT account from the one granted.
- Donor contributes the wrong token A/B pair.
- Insufficient token A or B balance.
- A quote becomes stale between simulation and approval.
- The lock amount is greater than unlocked liquidity.
- The pool or position account is not owned by the expected program.
- The position is already fully locked and a second add is rejected or requires a newly quoted state.
- The transaction reaches the chain but the HTTP response times out; the exact signature is inspected before retry.

The test archive should include the position PDA, NFT mint/account, grant signature, add-liquidity signature, permanent-lock signature, revoke signature, pre/post Position account snapshots and parsed events. The test must not use a static fixture to claim Mainnet support.

## 20. Mainnet rollout gates

The project should not open a public donor deposit form on the strength of SDK documentation alone. The SDK and program can be upgraded independently of WELP's deployment. The exact pinned package version, program ID, IDL, instruction discriminator and permission rules must match the deployed Mainnet program. The WELP project also needs a secure project-owned position NFT account and owner wallet, preferably a governance multisig.

A sensible rollout is:

1. Read-only DAMM v2 pool and Position account discovery for verified migrated WELP pools.
2. Devnet project-owned position creation, delegate grant, supporter add-liquidity, delegated permanent lock, revocation and account/event read-back.
3. Adversarial tests for all permissions, fee claim ownership, NFT account movement and stale or duplicate transactions.
4. Independent review of the full transaction messages and delegate authority model.
5. A low-value Mainnet canary with project governance approval after all prior gates are satisfied.
6. Public deposits only after the canary has confirmed the expected Project NFT owner, locked amount, zero unlocked amount, permission revocation and fee claimant.
7. A read-only public donor receipt page first; any additional position mutation path remains disabled until it passes its own approval and audit.

The first public deployment should not promise that deposits are guaranteed to be accepted at all times. It should pause if the pool is not verified, price state is stale, the SDK quote fails, the program ID or IDL changes, the donor lacks both assets, the position ownership check fails, the delegate grant is absent or too broad, or the permanent lock cannot be read back. In those cases, WELP must not request a signature.

The WELP manual migration submission remains a separate feature. The published Meteora Mainnet keeper documentation lists a standard WSOL threshold of 10 SOL, while WELP's custom Blitz/Titan reserve thresholds differ. Automatic keeper eligibility for WELP's pools remains unconfirmed until a real Mainnet migration is observed. Donor deposits after graduation require a migrated DAMM v2 pool; they cannot be accepted into a DAMM v2 position that does not yet exist.

## 21. Keep the existing 50/50 migration split intact

The current shared DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked and zero vesting allocation. That is the original migration allocation. A separate donor-funded DAMM v2 position is another position. It should be accounted separately and added to the pool's total locked-liquidity reporting only after its permanent-lock amount is read back.

The dashboard should use distinct rows for:
- Original partner migration position.
- Original creator migration position.
- Community-funded project-owned positions.
- Supporter-owned positions, if the product ever supports them.
- Aggregate DAMM v2 locked liquidity.
- Aggregate unlocked liquidity.
- Fees accrued and claimed by each NFT owner.

The total for all permanent locks must be calculated from the actual Position accounts and events, not from a 50/50 ratio multiplied by a notional migration amount. A configured allocation is not a deposit. A donation receipt is not a lock. A submitted lock transaction is not a confirmed lock. An event must match the position account state.

This matters commercially as well as technically. If WELP tells a supporter that their deposit increases locked liquidity, the project should show exactly how much liquidity was added and exactly how much was made permanently locked. It should not show the entire pool's TVL as though the supporter funded it. It should not call the contributor a partner in the original migration split. It should not imply that the contributor owns the project NFT.

## 22. Documentation and product wording

For Creator Studio, use "Optional first buy (SOL)" and show a blank field. Text should say: "Leave blank to create the pool without a purchase. Enter a positive amount if you want to bundle your own first buy. WELP does not set a fixed maximum; your wallet balance and exact Meteora quote determine what can be executed." The approval panel must display the exact net debit and minimum token output. The button label must reflect the selected branch.

For the market pages, use "Buy WLP" for a DBC trade. Explain that supporters receive tokens. Do not call the buy a donation or direct LP funding.

For the post-graduation funding page, use "Add liquidity to a project-owned position" or "Support permanently locked liquidity". Explain that both token assets are required at the current pool ratio. Explain that the project keeps the position NFT, grants temporary AddLiquidity and LockPosition permissions to the supporter, the supporter signs with their own wallet, and the permission is revoked after the deposit and lock are confirmed. State that the contributor does not receive the NFT or withdraw rights. Show token A/B inputs, lock amount and the receipt signatures before calling it complete.

For the lock dashboard, distinguish "configured permanent-lock allocation" from "confirmed on-chain permanent-lock position". A status flag should not turn green because the 50/50 config is decoded. It should only be complete after Position account read-back and lock-event reconciliation.

For fundraising copy, do not say "donations increase locked LP" unless the product has an actual donor flow. Until then, say "planned community-funded position deposits are under research; no WELP deposit address or Mainnet deposit form is currently active."

## 23. Implementation backlog and acceptance criteria

**Creator first buy**
- First-buy field blank by default.
- Empty amount creates pool only.
- Positive amount enters exact SDK first-buy quote path.
- No WELP-specific cap or fixed default amount is imposed.
- Technical limits are explained and handled fail-closed.
- Amount change invalidates the quote.
- Preview discloses minimum token output and slippage.
- No-buy and bundled-buy transactions each pass their own strict RPC allowlist.
- Tests cover success and failure on both paths.
- CI passes and the Production release SHA is verified before the UI is announced.

**Community locked LP**
- Position NFT is owned by project treasury/multisig.
- Exact DAMM v2 program ID/IDL/package version are pinned.
- Delegate permission mask is 129 (AddLiquidity plus LockPosition) and no extra permission is granted.
- Supporter funds both assets from their own token accounts.
- Exact liquidity delta and min/maximum amounts are quoted and simulated.
- Donor add-liquidity succeeds using delegate authority.
- Donor permanent-lock succeeds using LockPosition permission.
- Position account shows the expected permanentLockedLiquidity and zero unlocked amount for the donated amount.
- Project retains NFT and can claim fees.
- Donor cannot remove liquidity or claim fees.
- Project revokes delegate and the next delegated operation fails.
- EvtPermanentLockPosition event agrees with account state.
- Devnet archive includes all signatures and state snapshots.
- Independent security review passes.
- No Mainnet donor deposit switch until all prior gates are complete.

**Status and reporting**
- /api/status states that first buy is optional and not required.
- Historical Mainnet WLP receipt reports actual 0.0262512 SOL debit, 0.000123 SOL purchase and 133.996229 WLP received.
- Mainnet donor liquidity remains disabled until implementation.
- DBC keeper/migration uncertainty remains separately labelled.
- Pool feed must not imply a WELP donor deposit or migrated Mainnet LP lock before one exists.

## 24. Final recommendations

The first-buy change should proceed as a normal creator-launch feature, but only after its dual transaction forms pass the existing strict simulation and broadcast policies. The first-buy field should stay blank by default. The user must have a true choice: create a pool only or bundle a self-selected purchase. The actual 18 December WLP launch is preserved as the historical record of what was spent. There is no reason to erase or minimize that expense to implement the new default.

The community-funded locked-LP feature should proceed as a researched follow-on feature. Meteora's delegate model offers a plausible method for allowing supporters to add their own token pair to a project-owned position and then permanently lock it, while the project retains the NFT. The strongest first design is to grant only AddLiquidity and LockPosition, ask the contributor to fund both assets and sign the operations, then revoke the delegate and verify the on-chain lock. The project should retain the fee claim rights and should not grant removal or fee-claim permissions to the donor by default.

The feature must be tested with the exact SDK and program version used by WELP, on Devnet first. The upstream SDK tests are valuable design evidence, but they are not a substitute for WELP-specific tests or Mainnet verification. Do not claim that a donor has permanently locked LP until WELP has a signature, Position account read-back, matching lock event, project-owned NFT and permission-revocation proof.

The correct user promise is therefore: creators can launch without buying, or optionally choose their own initial buy; supporters may eventually add both pool assets to a project-owned DAMM v2 position through a restricted delegate flow, after it is tested and enabled. These two changes remove a mandatory capital requirement for creators and create a credible route for community-funded permanently locked liquidity without giving up project ownership.

## 25. References and source evidence

The following upstream sources were used to research protocol behavior. WELP must pin and verify the exact versions before implementation.

1. [Meteora DAMM v2 SDK repository](https://github.com/MeteoraAg/damm-v2-sdk) — current source for position creation, liquidity addition, delegate permission and permanent lock methods.
2. [Meteora DAMM v2 SDK changelog](https://github.com/MeteoraAg/damm-v2-sdk/blob/main/CHANGELOG.md) — version 1.4.4 notes the updateDelegatePermission method, permission enum and delegate signer change for position instructions including add-liquidity and permanent-lock.
3. [Meteora DAMM v2 SDK delegate-position tests](https://github.com/MeteoraAg/damm-v2-sdk/blob/main/tests/delegatePosition.test.ts) — tests delegated AddLiquidity and LockPosition, unauthorized signer rejection, and permission revocation.
4. [Meteora DAMM v2 SDK types](https://github.com/MeteoraAg/damm-v2-sdk/blob/main/src/types.ts) — enumerates AddLiquidity, RemoveLiquidity, fee-claim, reward and LockPosition permissions; defines CreatePosition, UpdateDelegatePermission and AddLiquidity parameter types.
5. [Meteora DAMM v2 SDK CpAmm service](https://github.com/MeteoraAg/damm-v2-sdk/blob/main/src/CpAmm.ts) — shows how updateDelegatePermission approves a delegate on the Token-2022 position NFT and writes the bitmask, how add-liquidity prepares token accounts under the signer, and how permanent lock uses the signer.
6. [Meteora DAMM v2 SDK generated IDL](https://github.com/MeteoraAg/damm-v2-sdk/blob/main/src/idl/cp_amm.json) — source for the exact program instructions and accounts, including the create-position payer and add-liquidity signer.
7. [Meteora DAMM v2 documentation](https://docs.meteora.ag/damm-v2) — product and developer documentation for pools, positions, liquidity and locks.
8. [Meteora DBC developer guide](https://docs.meteora.ag/developer-guides/dbc) — pool creation, first swap and graduation context.
9. [WELP project todo](PROJECT_TODO.md) — current acceptance checklist for optional first-buy and community-funded locked LP.
10. [WELP two-tier configuration and launch expense report](WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md) — historical financial examples with a dated correction for the blank-by-default optional first-buy design.
