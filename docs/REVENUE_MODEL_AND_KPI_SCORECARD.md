# WELP UP revenue model and growth scorecard

**Release boundary — 28 December 2026:** the expanded Mainnet partner trading-fee claim permission is in the reviewed source branch and is pending CI, merge and an explicitly approved protected Production deployment. Do not describe it as live on `welpup.fun` until `/api/status` reports the new deployed release SHA and role-specific flags.

**Status:** planning model. No forecast is a promise of revenue. Mainnet creator launches and verified, non-graduated DBC buys/sells are enabled. Original-creator DBC trading-fee claims are enabled for verified, non-migrated WELP pools. WELP platform pool-creation-fee claims are separately enabled across verified pools for the configured platform wallet (manual wallet approval only). Partner DBC trading-fee claims are enabled for the configured WELP partner wallet across verified, non-migrated WELP pools; partner pool-creation claims remain a separate manual claim type. DAMM v2 migration/LP claims remain gated.

## 1. Revenue streams in the current configuration

### Pool-creation fee allocation

Configured pool-creation fee: 0.01 SOL per created DBC pool.

| Recipient | Share | Amount per pool |
|---|---:|---:|
| WELP partner | 90% | 0.009 SOL |
| Meteora | 10% | 0.001 SOL |
| Total | 100% | 0.01 SOL |

This is the configured split for an eligible Mainnet pool-creation transaction. The 0.009 SOL WELP share is manually claimable only by the configured platform fee-claimer; it is not automatically collected. It is separate from PoolConfig rent, transaction fees, creator trading fees and Meteora's 0.001 SOL protocol allocation. Do not book it as collected WELP income until an on-chain transaction confirms the fee allocation and the partner amount has been claimed or otherwise reconciled.

### DBC trading-fee allocation

The current configuration assigns 20% of gross DBC trading fees to Meteora. The remaining 80% is split equally between creator and partner.

| Recipient | Share of gross DBC trading fees |
|---|---:|
| Meteora protocol | 20% |
| Token creator | 40% |
| WELP partner | 40% |

Creator and partner fees can accrue during bonding-curve trading; graduation is not the trigger for accrual. Accrued telemetry is not the same as a collected claim. WELP revenue reporting must distinguish accrued, claimable, claimed and reconciled amounts.

## 2. Trading revenue formula

Let:
- V = genuine DBC trading volume during the period.
- F = volume-weighted average effective gross DBC trading-fee rate.
- P = WELP partner share, currently 40% of gross DBC fees.

Then:

WELP gross partner fee allocation = V × F × P

At a 40% partner split, this is V × F × 0.40.

The effective fee F must be measured from real, correctly parsed on-chain transaction/fee data. Do not substitute the anti-sniper ending-fee cap for the average effective fee. The schedule starts at 99%, and its actual rate changes with elapsed time according to the selected Meteora SDK schedule.

## 3. Illustrative sensitivity table

The following are arithmetic scenarios, not market forecasts. Each row assumes a different average effective fee and excludes costs, refunds, failed claims, taxes, operational expenses and pool-creation income.

| Monthly genuine volume | At 0.25% average fee | At 0.50% average fee | At 1.00% average fee |
|---:|---:|---:|---:|
| $10,000 | $10 | $20 | $40 |
| $50,000 | $50 | $100 | $200 |
| $100,000 | $100 | $200 | $400 |
| $500,000 | $500 | $1,000 | $2,000 |
| $1,000,000 | $1,000 | $2,000 | $4,000 |

Example: $100,000 × 1.00% = $1,000 gross DBC fees. WELP's 40% allocation is $400. This is before costs and only if the volume and fee rate are genuine and the partner share is successfully collected.

## 4. Separate pool-creation revenue

WELP's configured partner allocation is 0.009 SOL per eligible pool creation. Keep this in SOL in the ledger. If a USD display is needed, use the timestamped exchange rate from the receipt date and preserve the SOL amount as the source of truth.

Pool-creation fee income must not be confused with:
- PoolConfig initialization rent.
- Transaction/network fees.
- Trading-fee claims.
- Creator's fee share.
- Meteora's protocol allocation.

## 5. Minimum revenue dashboard

For each pool/config and reporting period, record:

| Field | Meaning |
|---|---|
| Network | Mainnet or Devnet; never combine them |
| Tier | Blitz or Titan |
| Pool address | Verified DBC pool public key |
| Mint | Token mint public key |
| Config address | Verified PoolConfig public key |
| Creator | Public creator wallet |
| Partner fee claimer | Actual decoded address |
| Period start/end | UTC timestamps |
| Trading volume | Parsed genuine on-chain volume |
| Gross fee amount | Measured fee amount |
| Creator allocation | Actual 40% allocation where verified |
| Partner allocation accrued | Actual 40% allocation where verified |
| Partner amount claimed | Confirmed on-chain receipt |
| Pool-creation fee claimed | Confirmed partner receipt |
| Network costs | Actual SOL costs |
| Referral amount | Only approved and payable referral liability |
| Net contribution | Collected partner revenue less attributable costs |
| Evidence | Explorer URL and transaction signature |
| Reconciled by/date | Audit trail |

Never report a dashboard estimate as cash collected. Preserve transaction signatures and decoded source data.

For the public Rewards ledger, distinguish lifetime earned from current accrued and confirmed claimed balances. Use the on-chain cumulative DBC trading-fee metric plus each verified PoolConfig's creator percentage to derive lifetime creator and partner allocations; reconcile outstanding amounts against the current pool state. Pool-creation allocations are tracked separately from trading fees: 90% of the configured 0.01 SOL fee belongs to the WELP partner fee-claimer and 10% to Meteora. The partner claim bit identifies whether that per-pool amount has been claimed. Keep the platform ledger read-only for visitors and expose claim controls only to the configured partner wallet. Do not claim automatically or mirror balances in an off-chain database; transaction history and receipts remain on Solana.

## 6. Growth funnel metrics

Measure the following weekly:

- Prospects identified.
- Relevant personalised messages sent.
- Positive replies.
- Discovery calls booked.
- Discovery calls completed.
- Qualified creators.
- Pilot candidates.
- Pilots completed.
- Creators who activate after the relevant release gates.
- Repeat creators.
- Referred creators.
- Opt-outs and negative feedback.

Definitions:
- Reply rate = replies ÷ delivered first messages.
- Positive response rate = positive replies ÷ delivered first messages.
- Discovery conversion = completed discovery calls ÷ positive replies.
- Qualification rate = qualified creators ÷ completed discovery calls.
- Pilot conversion = completed pilots ÷ qualified creators.
- Activation rate = creators with a real approved live launch ÷ qualified creators.
- Repeat rate = repeat creators ÷ creators who had enough time to launch again.

Always show the denominator and date window. Small samples are volatile; do not claim statistical certainty from a handful of contacts.

## 7. First-month operating targets

These are founder workload targets, not performance predictions:
- Research 25–30 relevant prospects per week.
- Send 20–25 individually researched messages per week.
- Hold up to five useful discovery conversations per week if prospects agree.
- Identify three qualified pilot candidates during the first month.
- Recruit up to five founding creators for feedback.
- Publish two or three useful educational posts each week.

If quality conversations are weak, revise the positioning and target segment before increasing message volume or spending on ads.

## 8. Paid marketing gate

Do not buy ads or pay influencers until:
1. Public Mainnet token creation, pool creation, swaps and fee claims pass their release gates.
2. Creator-specific configurations are supported and verified.
3. At least three independent creators complete satisfactory pilots.
4. WELP can reconcile real partner revenue and user activity.
5. Acquisition cost and creator retention can be measured.

## 9. Monthly review questions

- Which creator segment had the most useful conversations?
- Which message produced qualified calls rather than empty replies?
- Why did qualified creators not proceed?
- Did the product meet the creator's launch requirements?
- Was the anti-sniper opening fee understood by both creator and buyers?
- What was genuine trading volume per activated pool?
- What partner fee was accrued, claimed and reconciled?
- Did creators return?
- What did support cost in founder hours?
- What must be fixed before increasing acquisition?

The business is working only when creators activate, users trade voluntarily, partner revenue is actually collected and customers return. Followers, waitlist signups and unclaimed fee estimates are supporting indicators, not revenue.
