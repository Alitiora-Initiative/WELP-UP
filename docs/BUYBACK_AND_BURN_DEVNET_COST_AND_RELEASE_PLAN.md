# WELP-UP Buyback & Burn
## Full expenses, Devnet acceptance, and Mainnet release plan

**Version:** 1.0  
**Date:** 2 January 2027  
**Products:** BLITZ and TITAN  
**Network sequence:** Devnet first; Mainnet only after both tiers and both contributor roles pass  
**Mainnet Buyback status:** Disabled  
**Custom WELP Solana program required for v1:** No

## 1. Executive decision

WELP-UP should build the first Buyback & Burn release using existing Solana and Meteora programs. A new WELP Rust/Anchor program is not automatically required just because the application introduces another feature. The current workflow can be coordinated by the WELP application while the underlying on-chain actions are performed by the already deployed Meteora DBC program, the SPL Token program, the Associated Token Account program and the Solana Memo program.

The first release is a voluntary, wallet-authorized allocation of earned trading fees. The original creator may allocate 25% of their own DBC creator fee share. WELP may allocate 25% of its own DBC partner fee share. Each participant claims their own fee share to their own wallet, then separately approves an exact-output DBC purchase with a maximum SOL input. The same purchase transaction includes an SPL BurnChecked instruction for exactly the tokens purchased. WELP does not take custody of either participant's SOL, does not store a private key and does not sign the transaction on behalf of either participant.

The DBC fee split remains unchanged. The gross trading-fee distribution currently gives 40% to the creator, 40% to the WELP partner and 20% to Meteora. A 25% allocation of each recipient's own 40% share is equivalent to 10% of gross trading fees for the creator and 10% for WELP. If both choose to participate, a combined 20% of gross DBC trading fees is directed to buyback. Meteora's 20% is untouched. There is no additional trading tax on buyers or sellers.

All tokens purchased by the buyback transaction are intended to be burned. The target is 100% of that transaction's purchased output, not 100% of circulating supply. A successful burn must be confirmed from the mint's actual supply reduction. A quote, a simulation, an API response or a submitted transaction signature is not proof that tokens have been burned.

The first implementation has two transaction stages. A wallet first claims its eligible fee share. Once the actual credited amount is known, the application builds the purchase-and-burn transaction. This separation is deliberate: if a claim succeeds but a later buy-and-burn attempt fails, the claimed SOL remains in that participant's own wallet. It is not sent to a WELP treasury and is not lost. The participant can review a fresh quote and decide whether to try again.

The release sequence is not optional. The feature is to be tested on Solana Devnet for both BLITZ and TITAN, using separate creator and partner test identities. A Devnet pass is followed by independent review and a small, owner-approved Mainnet pilot. The Mainnet flags remain false until the owner approves that stage. Existing DBC PoolConfigs are immutable and must not be recreated or modified for Buyback.

The budget conclusion is equally important: there is no new WELP program deployment cost in the initial design. There are still transaction fees, rent-exempt deposits for accounts that are created, variable buyback principal and possible external review costs. These must be displayed separately. Devnet uses faucet SOL, so the first technical acceptance run should not require a purchase of real SOL.

## 2. Product scope and the selected economics

The feature is a fee-income allocation, not a tax. It uses only fees that have actually accrued to the selected recipient. The creator cannot spend the WELP partner share. WELP cannot spend the creator share. The creator and WELP opt into the programme independently and sign their own transactions.

| Recipient | Current share of gross DBC trading fees | Buyback allocation of that recipient's share | Equivalent of gross DBC fees used for buyback | Share retained |
|---|---:|---:|---:|---:|
| Original creator | 40% | 25% | 10% | 30% |
| WELP partner | 40% | 25% | 10% | 30% |
| Meteora | 20% | 0% | 0% | 20% |
| **Total** | **100%** | — | **20%** | **80%** |

For every 1 SOL of gross DBC trading fees, the creator earns 0.40 SOL, WELP earns 0.40 SOL and Meteora receives 0.20 SOL. If the creator opts in, 0.10 SOL is the creator's buyback target. If WELP opts in, another 0.10 SOL is WELP's buyback target. The remaining 0.30 SOL of each recipient's share is not committed to buyback. The fee split itself is not changed.

The 25% value is stored as 2,500 basis points. The intended burn amount is 10,000 basis points, or 100% of purchased output. BLITZ and TITAN have independent configuration records. Enabling one tier must not enable the other. Enabling creator contribution must not enable partner contribution. The overall feature, the tier and the contributor role all have independent release gates.

All allocation arithmetic is done with integer lamports. For each pool and each contributor, the cumulative buyback target is the floor of the eligible lifetime fee income multiplied by 2,500 and divided by 10,000. Already confirmed SOL purchase principal is subtracted from the target. The current permitted amount for a new claim is the lowest of the remaining allocation, the current on-chain claimable fee balance and the user-approved per-transaction maximum.

A participant may claim an amount that is lower than their full target. A claim is not the same as a buyback. If 0.10 SOL is claimed and the exact-output purchase uses 0.092 SOL, only 0.092 SOL counts as buyback principal spent. The remaining 0.008 SOL stays in the participant's wallet. It is not automatically spent later, does not count as purchased token value and must not be reported as burned value.

Transaction fees and account rent are not buyback principal. They are displayed separately. The programme must never claim that the 25% allocation is a 25% tax, that the combined allocation is 20% of token supply, or that a burn guarantees a higher token price. The correct description is: "25% of the participating wallet's eligible DBC fee share is allocated to token buyback; the purchased tokens are burned after the wallet approves the transaction."

## 3. Why a new Solana program is not required for v1

A Solana program is a deployed on-chain executable that owns instruction logic and account validation. A web application does not need to deploy a new program every time it combines instructions from programs that already exist. The Solana runtime can execute a transaction containing instructions for multiple programs, provided each instruction is valid and the required signers approve the message.

The first Buyback implementation uses:
- Meteora DBC for creator and partner DBC fee claims.
- Meteora DBC for the exact-output token purchase.
- SPL Token for BurnChecked.
- Associated Token Account for canonical token-account creation where needed.
- Memo for the separate signed opt-in record.
- The Solana runtime for transaction atomicity and signature verification.

WELP-UP performs the off-chain coordination. It reads the pool, config, mint and fee metrics; verifies the creator or partner identity; computes the allowed amount; builds the SDK transaction; obtains a fee quote; simulates; displays the cost and transaction purpose; and asks the connected wallet to sign. Existing on-chain programs then execute the claim, swap and burn.

The DBC SDK version pinned in this repository is 2.0.1. Its changelog documents an ExactOut quote overload that returns a non-optional maximumAmountIn field ready for the swap2 builder. Meteora's pool-function reference describes swap2 support for ExactIn, ExactOut and PartialFill, and explains that ExactOut uses amountOut and maximumAmountIn. That is the key mechanism for preventing a buyback from spending more SOL than the approved fee allocation. This must still be tested with the exact pinned version and live Devnet account state; public documentation is not a substitute for CI or on-chain evidence.

BurnChecked is already part of the SPL Token program. It requires the caller to supply the mint decimals and reduces both the token-account amount and the mint's total supply by the same amount. The token-account owner or an approved delegate must authorize the burn. The application must validate the account, mint, decimals, authority and amount before asking for a signature.

A new WELP program might become appropriate if a later product requirement changes. For example, an owner might require a hard on-chain allocation counter that applies even when a creator uses another DBC interface; a program-owned vault; an on-chain escrow; a multi-party approval flow; or a state machine that enforces a universal spending policy. Those are new custody and authority requirements, not just a user-interface option. They require a new program architecture, program-derived accounts, upgrade-authority decisions, a compiled binary, deployment funding, independent audit, program tests and a migration plan.

The v1 programme is a voluntary commitment. A signed Memo opt-in is public and auditable, but it does not lock the Meteora fee accumulator. A creator still controls their own fee-claim authority and may be able to claim fees through another client. WELP must describe this honestly. It must not say that the 25% creator allocation is enforced by Meteora or by a custom WELP program when no such program exists.

For this reason, the first decision is to prove the existing-program architecture on Devnet. Do not commission a custom program merely because "Solana programmes cost money". Deploying a new executable without an explicit need adds permanent rent capital, deployment complexity and a new smart-contract security surface. It does not automatically make the buyback safer.

## 4. Full expense breakdown

Four cost categories must be kept separate: network fees, rent-exempt account deposits, buyback purchase principal and external development/security services. A single unexplained "Solana program fee" is not an acceptable quote.

### 4.1 New custom WELP program

| Expense | V1 planned amount | Explanation |
|---|---:|---|
| New WELP program deployment | 0 SOL | V1 uses already deployed Meteora and SPL programs. |
| New executable account rent | 0 SOL | No custom WELP executable is deployed for V1. |
| New WELP state PDA rent | 0 SOL | No custom programme state account is required for this wallet-authorized design. |
| New upgrade authority | None | There is no new WELP programme upgrade authority in V1. |
| Custom-program audit | Not commissioned for V1 | There is no WELP binary to audit; application transaction policies still require review. |

This is a genuine zero for the proposed first architecture, not an assertion that all Solana actions are free. If the owner later chooses a custom program, the binary must first be compiled and measured. The deployment wallet then obtains the rent-exempt minimum for the exact executable and buffer accounts from the intended cluster. A programme's size changes its deployment funding requirement.

### 4.2 Base network fees

Solana's documented base fee is 5,000 lamports per required signature, plus an optional priority fee. The priority component depends on compute-unit price and compute-unit limit. The current Devnet test runner sets a compute-unit limit and does not set an extra compute-unit price. The exact fee for each transaction is queried from the target RPC. The estimate below is an arithmetic forecast only.

| Devnet transaction per tier | Signatures assumed |
|---|---:|
| Create DBC PoolConfig | 2: partner payer and config keypair |
| Create pool plus first buy | 2: creator payer and mint keypair |
| Creator opt-in Memo | 1 |
| Partner opt-in Memo | 1 |
| Follow-up buy | 1 |
| Sell | 1 |
| Creator fee claim | 1 |
| Creator ExactOut buy plus BurnChecked | 1 |
| Partner fee claim | 1 |
| Partner ExactOut buy plus BurnChecked | 1 |
| **Total** | **12 signatures / 10 transactions** |

Twelve signatures at 5,000 lamports each equal 60,000 lamports, or 0.00006 SOL for one tier. Two tiers are approximately 0.00012 SOL in base fees. The calculation assumes the ten transactions described above and one wallet signer plus an additional config or mint signer in the two setup transactions. Additional signatures, retries or changed transaction structure alter the result.

### 4.3 Rent-exempt deposits

Rent-exempt funding is a deposit in an account, not a subscription paid to WELP. Solana's documentation gives the formula as (128 + account data size in bytes) multiplied by the network's lamports-per-byte rate. At the documentation's October 2026 rate of 5,080 lamports per byte, a standard 165-byte SPL token account has a 0.00148844 SOL minimum. The current amount must always be read from getMinimumBalanceForRentExemption. Never hard-code an illustrative figure as a guaranteed quote.

| Account-size example | Data bytes | Illustrative rent deposit | Approx USD | Approx KES |
|---|---:|---:|---:|---:|
| Standard SPL token account | 165 | 0.00148844 SOL | 0.0856 | 11.12 |
| Generic 1 KiB state account | 1,024 | 0.00585216 SOL | 0.337 | 43.8 |
| Sample 18,504-byte program executable | 18,504 | 0.09465056 SOL | 5.44 | 707.23 |
| 100 KiB program executable | 102,400 | 0.52084224 SOL | 29.94 | 3,891.72 |
| 250 KiB program executable | 256,000 | 1.30113024 SOL | 74.80 | 9,722.01 |
| 500 KiB program executable | 512,000 | 2.60161024 SOL | 149.57 | 19,439.17 |
| 1 MiB program executable | 1,048,576 | 5.32741632 SOL | 306.27 | 39,806.32 |
| 2 MiB program executable | 2,097,152 | 10.65418240 SOL | 612.51 | 79,607.79 |

The program executable rows are explanatory examples only. The 18,504-byte row is the sample program in Solana's deployment guide, not a WELP binary. V1 does not pay any of those executable rent amounts. A new SPL token account may require the standard account rent if it does not already exist. Across two tiers and two contributors, if every participant needs a new token account, four 165-byte accounts would represent approximately 0.00595376 SOL of rent deposits at the cited rate. The claim or swap transaction may create the account. The app must detect that case and display the actual rent.

The existing WELP Mainnet tier configs were already initialized. Historical receipts show about 0.0030282 SOL of rent and 0.00001 SOL network fee per config setup. This is historical evidence for those exact accounts, not a static amount to use in future quotes. Buyback does not require reinitializing either immutable Mainnet PoolConfig.

### 4.4 Existing launch fees are not buyback fees

The current WELP launch specification describes a 0.01 SOL DBC pool-creation fee. Its configured split is 0.009 SOL to the partner side and 0.001 SOL to the protocol. Standard SPL metadata creation also has its own separate 0.01 SOL Metaplex protocol fee, plus metadata account rent. A new token launch also creates a mint, pool, vaults and token accounts. The initial buy is purchase principal.

Those expenses happen when a new pool is created. A Buyback on an already-existing BLITZ or TITAN pool must not charge the DBC pool-creation fee again, must not charge the Metaplex metadata creation fee again and must not create a new PoolConfig. The Devnet acceptance runner deliberately creates fresh, disposable test pools. Their setup costs are test-environment costs, not recurring production buyback costs.

### 4.5 Buyback principal

The SOL spent to purchase tokens is not a deployment fee. It is the creator's or partner's own eligible DBC fee income being exchanged for the pool token. It varies with accrued fees, the chosen 25% allocation, the DBC curve price, price impact, slippage and the maximum input cap. There is no honest fixed amount to quote before the pool has earned fees.

If a creator has 0.10 SOL of eligible creator fee share, the 25% target is 0.025 SOL. If the ExactOut quote requires at most 0.023 SOL, the wallet may approve that maximum. If the quote requires 0.026 SOL, the app must reduce the desired token output or stop. It must not take the additional 0.001 SOL from the creator's ordinary wallet balance.

The actual DBC input, network fee, rent deposit, token output and burned amount are separate report fields. Unused claimed SOL remains in the wallet. It is not silently spent later.

### 4.6 Development and external services

The first workflow uses the existing repository, existing GitHub Actions, existing package versions and an existing Devnet RPC route. It does not inherently require a new Vercel project, a new database subscription or a new Helius plan. Whether existing provider plans have enough request quota depends on the account's current usage. Check actual billing and quota before upgrading any service.

Independent security review is not a Solana protocol fee. It is a separate professional service. Get a written scope and quote for application transaction building, claim authorization, buy-and-burn validation, accounting, replay handling and evidence reconciliation. A custom Rust programme, if ever required, is a separate audit scope.

The current CI also has an existing dependency audit problem. The earlier full CI run passed lint, typecheck, repository tests and Next.js build, but the production dependency audit failed because pinned transitive packages include high-severity WebSocket advisories. The audit must not be bypassed or weakened. Resolve or formally assess this issue before Mainnet; it is not a Buyback transaction fee.

## 5. Devnet funding and cost expectations

Devnet SOL has no Mainnet purchasing value. The test should use the official faucet and the existing persistent Devnet partner test signer. The current acceptance runner expects at least 0.05 Devnet SOL in the partner test wallet and requests 0.25 Devnet SOL for a temporary creator wallet. Those amounts are test-network working balances, not KES payments or a Mainnet budget.

The two fresh test pools may incur the existing DBC pool creation charge and the standard metadata creation charge. The runner's first buys and follow-up buys are small test purchase capital. The exact account rents are read live. The test's transactions are simulated and their exact fee quotes are fetched before send. The evidence artifact records the actual transaction fees, account rent, claim credits, buyback inputs and burn amounts. If a fee, rent or test balance is higher than expected, the runner should fail closed and report the missing amount instead of silently requesting more funds.

The 0.05 Devnet SOL partner minimum is a preflight gate, not a promise that every test can complete under a fixed 0.05 balance. The partner wallet may pay the rent for two temporary PoolConfigs, receive partner fee claims, and fund any token account rent required by claim or swap instructions. The creator faucet balance is intended to cover the fresh pool creation, token metadata, initial and follow-up trades, network fees, and account setup. The actual balances before and after each stage must be preserved in the test output.

For planning the two-tier run, the existing launch economics imply the following expected creator-side test outflows before rent and exact RPC fees. The DBC pool-creation charge is 0.01 SOL per fresh test pool, and the standard SPL metadata creation fee is a separate 0.01 SOL per token. The first buy and follow-up buy are 0.005 SOL each for each tier. These are test-pool setup charges and trade principal; they are not fees that a Mainnet Buyback run on an already-existing pool should pay again.

| Two-tier Devnet test item | Per tier | BLITZ + TITAN total | Who normally pays in this test |
|---|---:|---:|---|
| WELP DBC pool-creation fee | 0.01 SOL | 0.02 SOL | Creator test wallet |
| Metaplex metadata creation fee | 0.01 SOL | 0.02 SOL | Creator test wallet |
| First-buy capital | 0.005 SOL | 0.01 SOL | Creator test wallet |
| Follow-up-buy capital | 0.005 SOL | 0.01 SOL | Creator test wallet |
| **Subtotal before rents and network fees** | **0.03 SOL** | **0.06 SOL** | **Creator test wallet** |
| Approximate DBC PoolConfig rent | about 0.003 SOL | about 0.006 SOL | Partner test wallet; exact rent is queried |
| Possible new partner token-account rent | up to 0.00148844 SOL per token | up to about 0.00297688 SOL for two tiers | Partner test wallet; only if the claim path creates the account |
| Base network fee estimate | about 0.00006 SOL per tier | about 0.00012 SOL | Fee payers according to transaction |

The 0.06 SOL subtotal is not a hard cap for the whole Devnet run. It excludes rent for the DBC pool account, mint, vaults and any other SDK-created accounts, as well as exact network fees and any retry. Some sell proceeds may return SOL to the creator after the sell transaction. The 0.25 Devnet creator faucet airdrop is a working-balance target intended to cover this test activity, not a promise that the exact final wallet balance will be 0.19 SOL. The workflow must report actual debits and account deposits instead of assuming the table is the final total.

The partner-side 0.05 Devnet SOL preflight balance is intended to cover two config rents, possible partner token-account rent and partner-signed transactions. It is not a payment to WELP or a vendor. The exact amount used is read from Devnet and retained in the evidence report.

The 0.005 SOL first buy and 0.005 SOL follow-up buy in each tier are trade capital, not developer fees. The creator sells a portion of the tokens to produce additional DBC fee activity. The amount of fee income depends on the configured anti-sniper schedule and the actual transactions. If the creator and partner fee metrics do not increase after opt-in, the test is not allowed to claim invented fees. It must report insufficient post-opt-in fee accrual and stop.

The approximate base transaction fee forecast for both tiers is 0.00012 SOL, or less than one Kenyan shilling using the indicative exchange rate below. That is not the total account rent or test-token setup cost. The Devnet faucet supplies the SOL, and there should be no user cash outlay to run the protocol acceptance test. If the faucet rate-limits or rejects the request, get more Devnet SOL through an approved faucet process. Do not substitute Mainnet SOL.

The account deposits may remain in the test accounts after the run. The test report should identify them. Do not automatically close DBC configs, pools, token accounts or mints as part of the first acceptance run. A later cleanup plan may close test-only token accounts only after confirming zero balances and no other programme dependency. The DBC pools and configs are valuable evidence and should remain queryable during review.

A single-tier pass is partial evidence. The workflow allows all, BLITZ or TITAN, but Mainnet cannot be considered until both tiers have passed. A creator-only pass does not prove partner authorization. A partner-only pass does not prove creator authorization. A static unit test pass does not prove that an actual Devnet transaction succeeded. The final report must say exactly which stage was executed and which evidence was observed.

## 6. Exchange-rate assumptions for illustrative KES amounts

For the example conversion only, this document uses an indicative 2 January 2027 rate of 1 SOL = 57.49 USD and 1 USD = 129.97 KES, giving approximately 7,471.98 KES per SOL. These figures are not a quote from a Kenyan exchange or a wallet provider. They exclude on-ramp charges, exchange spreads, withdrawals and any bank or mobile-money fees. SOL price can change materially between the time of calculation and execution.

| SOL | Approx USD | Approx KES |
|---:|---:|---:|
| 0.000005 | 0.0003 | 0.04 |
| 0.00012 | 0.0069 | 0.90 |
| 0.00148844 | 0.0856 | 11.12 |
| 0.0030282 | 0.1741 | 22.63 |
| 0.01 | 0.5749 | 74.72 |
| 0.09465056 | 5.4415 | 707.23 |
| 0.52084224 | 29.9432 | 3,891.72 |
| 1.30113024 | 74.8020 | 9,722.01 |
| 2.60161024 | 149.5666 | 19,439.17 |
| 5.32741632 | 306.2732 | 39,806.32 |
| 10.6541824 | 612.5089 | 79,607.79 |

A 0.01 SOL launch fee is around KSh 74.72 at this indicative rate, but it applies to pool creation and not to each buyback. A standard 165-byte token-account deposit is about KSh 11.12 at the cited rent parameter, but the live RPC quote must be used for any real account. The 18,504-byte executable program example is around KSh 707.23 of rent at the cited rate, but there is no reason to pay that for the initial version because no custom executable is being deployed.

The Mainnet budget should be quoted in SOL and displayed in SOL first, with an approximate KES equivalent for convenience. The SOL amount and exact transaction cost are authoritative. If the app shows KES, it should show the price source and timestamp. Do not make a KES value the hard on-chain spend cap because the transaction itself consumes SOL.

## 7. Devnet architecture and test identities

The Devnet acceptance runner is isolated from the production Mainnet configuration. It only accepts HTTPS RPC hosts for Devnet Helius or the official Solana Devnet endpoint. It does not use the active-cluster abstraction, and it rejects a Mainnet hostname. The manual GitHub Actions workflow is triggered through workflow_dispatch and is not an automatic Mainnet deployment workflow.

The partner role uses the existing persistent Devnet test signer stored in the GitHub Actions secret named DEVNET_TEST_KEYPAIR. The temporary creator role is a new Keypair created in process memory for the test and funded with a faucet airdrop. The test prints public wallet addresses and transaction signatures only. It does not write private keys into the repository or artifact. It zeroes the key byte arrays in finally blocks.

Each test tier gets a fresh DBC PoolConfig and a fresh token pool. The partner test wallet is configured as fee claimer and pays config rent. The temporary creator is the leftover receiver and pool creator. This arrangement is intentional: the partner is not the creator and the creator is not the partner. The test must demonstrate that each claim path checks the correct on-chain role.

The runner uses the existing WELP Meteora curve builder and pinned DBC SDK version. It verifies the new PoolConfig against the tier profile, including the fee-claimer, leftover receiver, SOL quote mint, supported SPL token type, decimals, creator fee split, supply and migration quote threshold. It creates a new pool and mint, verifies the pool and mint from chain, and checks that the mint authority and freeze authority have been revoked as expected.

The test then records two separate Memo statements. The creator signs the creator opt-in; the partner signs the partner opt-in. Each memo includes the pool, mint, config, tier, version and selected allocations. The activation baseline is read only after both memos are confirmed. The initial pool first buy is deliberately excluded. This prevents pre-opt-in activity being counted as a buyback commitment.

The test creates follow-up DBC trading activity and then reads the creator and partner fee metrics. It calculates each post-opt-in fee delta relative to the baseline and refuses to proceed if either role has no positive eligible fees. It uses the accounting policy to calculate a 25% claim ceiling. The creator claims to the creator wallet and the partner claims to the partner wallet. Both claims are built with the SDK and their actual credited SOL is reconciled after transaction fee and newly created account rent.

The runner next obtains an ExactOut quote for the selected token. It uses a maximum SOL input no greater than the actual claim credit and no greater than the remaining allocation. It adds BurnChecked for exactly the selected output to the same transaction. The runner verifies that it has exactly one DBC swap2 instruction and one BurnChecked instruction, that the burn occurs after the swap, and that the signer, token account, mint, amount and decimals are the expected ones.

The exact transaction is simulated, fee-quoted and then sent on Devnet. After confirmation the runner reads the mint supply, the token-account balance and the wallet SOL balance. It checks the supply reduction, token-account delta and actual SOL input after fee and rent adjustments. It publishes the public evidence JSON and a GitHub Actions step summary. It does not change a Mainnet feature flag or write a Mainnet config.

## 8. Devnet acceptance matrix

Both BLITZ and TITAN must pass the complete matrix. The branch contains static tests for Devnet host restrictions, independent identities, exact-output input caps, burn amount checks, opt-in recording and secret handling. Those tests are necessary but not sufficient. The manual Devnet run must also generate confirmed on-chain receipts.

| Acceptance stage | BLITZ required | TITAN required | Evidence |
|---|---|---|---|
| Devnet-only connection | Pass | Pass | RPC hostname check |
| Separate partner and creator identities | Pass | Pass | Two distinct public keys |
| DBC PoolConfig created and read back | Pass | Pass | Config address and signature |
| Pool and mint created and verified | Pass | Pass | Pool/mint addresses and signature |
| Creator opt-in signed | Pass | Pass | Memo signature and slot |
| Partner opt-in signed | Pass | Pass | Memo signature and slot |
| Pre-opt-in fees excluded | Pass | Pass | Baseline and post-opt-in fee metrics |
| Positive creator fees accrued | Pass | Pass | On-chain creator fee delta |
| Positive partner fees accrued | Pass | Pass | On-chain partner fee delta |
| Creator claim stays with creator | Pass | Pass | Claim transaction and SOL credit |
| Partner claim stays with partner | Pass | Pass | Claim transaction and SOL credit |
| Claim amount limited to 25% | Pass | Pass | Integer-lamport allocation record |
| ExactOut buy within max input | Pass | Pass | DBC quote and landed transaction |
| BurnChecked exactly matches output | Pass | Pass | Token instruction and mint supply delta |
| No purchased tokens remain in wallet | Pass | Pass | Token-account pre/post balance |
| Transaction fee and rent separated | Pass | Pass | Fee and account rent fields |
| Public-only evidence artifact | Pass | Pass | JSON artifact and transaction links |

The runner must stop on an incomplete result. If the claim has no eligible balance, it must not submit a claim. If ExactOut cannot find a positive output within the max input, it must not submit the swap. If the DBC transaction has an unknown programme or an extra DBC instruction, it must not submit. If BurnChecked is not for the exact amount and expected mint, it must not submit. If the transaction exceeds the Solana legacy size limit, it must not submit. If simulation fails, it must not submit.

If a transaction is sent and the RPC response is lost, the runner must inspect the exact signature before any retry. It must not generate a second buyback transaction merely because it did not receive the first HTTP response. If a confirmed transaction cannot be read, the evidence should say "confirmed but read-back incomplete" and require manual inspection. It must not mark a burn as complete without reading the mint supply reduction.

A successful test on one tier does not automatically certify the other. A successful creator test does not certify the partner claim. Both tier rows and both contributor rows must have independent signatures. The same commit SHA must be associated with the evidence artifact. If the code changes after the run, repeat the relevant tests and regenerate evidence.

## 9. Mainnet release gates

Mainnet is not a continuation of the Devnet workflow. It is a separate release with separate RPC endpoints, wallet identities, feature flags and live assets. The Mainnet configuration must not point to a Devnet config or reuse a Devnet signer. Existing BLITZ and TITAN Mainnet PoolConfigs are already finalized and immutable. Buyback should not recreate them or modify their DBC fee parameters.

Before any Mainnet transaction, the team must satisfy the following gates:

1. Both BLITZ and TITAN Devnet acceptance passes.
2. Creator and partner roles independently pass for both tiers.
3. The evidence artifact matches the exact feature branch commit under review.
4. CI lint, typecheck, all required tests and Next.js build pass.
5. The production dependency audit failure is resolved or formally assessed and approved. The audit step must not be removed or weakened.
6. An independent reviewer verifies fee accounting, opt-in parsing, instruction layouts, max input cap, token account authority, BurnChecked amount, transaction order and replay handling.
7. The Mainnet creator path verifies the original on-chain creator.
8. The Mainnet partner path has a dedicated, narrow authorization policy and does not widen general partner trading-fee claim access.
9. The application has a durable way to index opt-in transactions and verify activation slots.
10. The ledger can reconstruct lifetime eligible fee income and prior buyback spend from on-chain evidence without double counting.
11. Mobile wallet signing and message-preservation checks are tested.
12. Unknown-submission recovery is tested and never replays automatically.
13. The owner approves the first Mainnet pool, wallet roles, amount cap and test sequence.
14. A small creator Mainnet claim and buyback receipt is confirmed and reconciled.
15. A small partner Mainnet claim and buyback receipt is confirmed and reconciled.
16. Both BLITZ and TITAN have tier-specific evidence before either is enabled for normal users.
17. The owner explicitly authorizes the feature flags to be turned on.

The first Mainnet cycle should be small. A user must see the exact claim amount, buy output, maximum SOL input, network fee, account rent and burn amount before signing. The first partner claim must not use the existing general partner claim route as a shortcut. The general partner trading-fee claim flag remains false unless a separately reviewed policy changes it. The first creator claim must still verify the original creator. No wallet key should be stored on a server.

Feature flags should be independent. The overall flag must be enabled before tier or contributor gates can become active. Creator and partner flags are distinct. BLITZ and TITAN flags are distinct. The authorization function must return false for invalid tier or contributor values. A release operator must verify these exact values on the deployed build before communicating that the programme is live.

No Mainnet DBC PoolConfig should be recreated for Buyback. The selected fee allocations are application policy and a voluntary opt-in, not a new DBC configuration field. If the future requirement becomes a universal on-chain enforcement rule, stop and design a new program rather than attempting to mutate the existing immutable PoolConfig.

## 10. Incident handling and operational records

The application must show the programme as a sequence of verifiable states: not opted in; opted in, no fees accrued; eligible fees available; claim quote ready; claim awaiting wallet approval; claim submitted; claim confirmed; buy-and-burn quote ready; buy-and-burn awaiting approval; buy-and-burn submitted; burn confirmed; read-back incomplete; or reconciliation required.

The app must not confuse a prepared quote with a submitted transaction. It must not confuse a submitted signature with a confirmed transaction. It must not confuse a confirmed transaction with a verified burn. A burn is verified only after reading the mint supply reduction and the contributor token-account balance. The dashboard should keep claims, purchases and burns separate.

A record for each pool and contributor should contain the opt-in signature and slot, tier, pool, mint, wallet, cumulative eligible fees, current claimable amount, claim signature, actual SOL credited, buyback signature, exact token output, actual SOL input, max input, transaction fee, any new account rent, pre- and post-mint supply, and token-account pre/post balance. The indexer must be able to reconstruct the same values from Solana history.

If the app cannot reconcile a claimed amount, it should pause that contributor's next Buyback transaction for the pool. If a mint supply change differs from the BurnChecked amount, the pool should be marked for review and the application should not report a successful burn. If an RPC response is lost after a possible submission, inspect the exact transaction signature. Never automatically replay a claim or buyback because the user refreshed the page.

If a failure occurs, pause the affected tier or contributor flag rather than unnecessarily disabling unrelated creator launches or DBC trades. Preserve signatures, logs and account state. Do not transfer funds manually as a workaround. Do not create a second transaction until the previous signature is inspected. If a user cancels before signing, no transaction has been submitted. If a claim succeeded and the buyback was cancelled, the SOL remains in the contributor's wallet and the dashboard must say exactly that.

The public status page and token detail page should not invent a buyback total from pending or failed operations. Only confirmed transactions count. The programme should show "not yet verified" when the explorer or RPC cannot confirm the source. A failed claim must not increase cumulative claimed amount. A failed buyback must not increase cumulative SOL spent. A confirmed burn must not be counted twice if the user retries a page request. Event indexing should be idempotent by transaction signature, pool, contributor and instruction ordinal.

The platform should make it easy to inspect the evidence from a block explorer. Each successful claim and burn should include a transaction link. The display should say the network, tier and mint so that a Devnet receipt cannot be mistaken for Mainnet. Devnet evidence must be marked "DEVNET — TEST ONLY". It must never appear in Mainnet trading totals or production leaderboards.

## 11. Delivery milestones and what is not yet complete

The first foundation commit adds the versioned tier policy, integer-lamport allocation calculations, tests and false-by-default Mainnet gates. The next Devnet implementation adds a manual workflow and test runner for BLITZ and TITAN. The branch contains those artifacts, but the runtime Devnet acceptance has not yet been executed. A pushed workflow file is not a completed Devnet test, and a static test passing in CI is not proof of an on-chain burn.

Milestone A: static readiness. Lint, typecheck, static tests, security tests and application build must pass. The dependency audit failure must be handled separately. The current run has shown the Buyback static tests and the full application build pass, but the job fails at npm audit because of existing high-severity transitive dependency advisories. This must not be hidden by removing the audit.

Milestone B: manual Devnet run. Start the manual workflow for BLITZ and TITAN. If the existing Devnet partner signer secret is absent or has insufficient Devnet SOL, configure or fund that test identity using the Devnet faucet. Do not put private keys in the workflow input. The workflow should publish a public-only evidence artifact and step summary.

Milestone C: fix and repeat. Any failure in PoolConfig validation, fee accrual, claim calculation, fee credit, exact-output quote, transaction size, simulation, burn instruction, supply reduction or SOL reconciliation must be fixed and tested. Changes to transaction construction require a fresh Devnet run for the affected tier and role. If common logic changes, rerun both tiers.

Milestone D: product integration. Add explicit creator opt-in control to the BLITZ and TITAN launch experience. The launch flow must state the fee allocation in plain language. Persist the signed opt-in record and activation slot. Add a creator view of their own allocation and burn receipts, and a partner view restricted to the authorized WELP wallet. Do not place creator private data in the public platform dashboard.

Milestone E: Mainnet transaction integration. Use exact SDK instructions, strict per-action authorization and wallet signing. The partner path remains separately gated. The app should have a dedicated policy for the approved Buyback transaction shape instead of broadening the existing general partner claim path. The current fee-claim-only and DBC trade relays must remain unchanged unless independently reviewed.

Milestone F: independent review and Mainnet pilot. Review the claim, purchase and burn instruction policies; fee accounting; opt-in history; wallet message preservation; unknown submission recovery; and production dependency audit. Then perform one small owner-approved Mainnet cycle and inspect the receipts. Only after that should the owner consider enabling flags.

The first Mainnet test does not need a new DBC config, new token or new pool. It should use an existing verified WELP pool that has the correct creator and partner authorities. Do not change the pool's immutable DBC curve or fee profile. Do not enable DAMM v2 buybacks in this first release. A migrated pool requires a separate DAMM v2 design and is out of scope.

The owner must approve the public wording, the 25% allocation policy, the activation and revocation policy, the minimum claim amount, the maximum per-transaction spend, the first Mainnet test cap and the specific wallets that will sign. The engineer must prove every instruction, signer and amount. The independent reviewer must verify that the security boundary matches the documentation. The release operator must verify the exact commit and flags. All roles should be recorded.

## 12. Explicit limitations

The creator's 25% allocation is voluntary in v1. The creator controls their DBC fee-claim authority and may be able to use an external client to claim fees outside WELP-UP. The application can report the opt-in and the on-chain history it can verify, but it cannot truthfully claim that a Memo locks 25% of all future fees. Hard enforcement against arbitrary clients would require a different authority design and potentially a new program.

The 100% burn target applies only to the token output of a successful buyback transaction. It does not burn the creator's old token balance, partner-held tokens, the pool reserve, LP positions or all circulating supply. It does not guarantee a price floor, appreciation, demand or profitability.

The first release supports standard SPL-token pools that are verified as WELP non-graduated DBC pools. Token-2022 transfer-hook pools, migrated DAMM v2 pools, arbitrary aggregator routes, third-party pools and custom vaults are not included. A future DAMM v2 route must be designed and audited independently.

The current test runner is not a persistent production accounting database. It is a Devnet acceptance harness and emits public evidence for the test. Product persistence, event indexing, public dashboard and creator-facing UX are subsequent integration milestones. The presence of the pure accounting function does not mean the application already has a complete production indexer or every accounting event.

The Devnet run does not automatically enable Mainnet. The Mainnet flags remain false. Existing Mainnet fee-claim restrictions remain unchanged. The branch does not merge itself and does not deploy to Vercel. The owner must explicitly authorize the production release after reviewing the Devnet and Mainnet evidence.

## 13. Reference material and calculation sources

The cost and implementation assumptions in this document should be checked against the following sources when the code is reviewed:

- Solana transaction fees: https://solana.com/developers/docs/core/fees
- Solana rent and rent-exempt minimums: https://solana.com/developers/docs/core/rent
- Solana program deployment and executable account size: https://solana.com/developers/docs/programs/deploying
- Solana token burning and BurnChecked: https://solana.com/developers/docs/tokens/basics/burn-tokens
- Meteora DBC TypeScript SDK pool functions: https://docs.meteora.ag/developer-guides/dbc/typescript-sdk/reference/pool-functions
- Meteora DBC SDK changelog for the 2.0.1 ExactOut quote overload: https://github.com/MeteoraAg/dynamic-bonding-curve-sdk/blob/main/packages/dynamic-bonding-curve/CHANGELOG.md
- Kraken SOL/USD reference: https://www.kraken.com/convert/sol/usd
- USD/KES indicative reference: https://conversionrate.today/usd-to-kes

The exchange rates used in this document are illustrative references for 2 January 2027. They are not an on-ramp quote. The fee and rent values must be queried from the target Solana cluster at transaction-preparation time. If the live rate changes, the application must show the new quote rather than reuse a value from this document.

---

## Final release decision

**Do not deploy a custom WELP Solana program for v1. Do not spend Mainnet SOL to test. Complete the Devnet workflow first for BLITZ and TITAN, with creator and partner identities kept separate. Verify every claim, ExactOut purchase and BurnChecked receipt. Resolve the existing CI dependency audit issue and obtain independent security review. Only then configure Mainnet under separate tier and contributor gates after explicit owner approval.**