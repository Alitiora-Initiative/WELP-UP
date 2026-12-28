# WELP UP referral and launch-partner programme

**Status: proposal only. Not implemented in code and not an active payment promise.**

This document proposes a simple, measurable referral model. The team must approve the terms and obtain appropriate legal/tax review before advertising it, accepting referrals on those terms or making payouts.

## 1. Purpose

Reward a person or community partner for introducing a creator who becomes a genuine WELP customer. The goal is qualified creator activation and repeat use, not recruitment for its own sake, token speculation or trading-volume manipulation.

## 2. Proposed reward

Proposed pilot:
- Reward: 10% of WELP's eligible, actually collected partner-fee revenue attributable to the referred creator.
- Duration: first 90 days from that creator's first eligible live pool.
- Payment basis: only after the relevant partner revenue is confirmed as received/claimed and reconciled.
- Payment cadence: monthly reconciliation after finance and compliance approval.
- Payment asset and minimum payout: to be decided before the programme is activated.

This is a proposed commercial rate, not an existing repository feature. It can be changed before launch, but must not be changed retroactively after a referral agreement has been accepted.

## 3. What counts as eligible revenue

The current repository defines separate configured fee paths:
- 90% of the 0.01 SOL pool-creation fee is allocated to the WELP partner fee claimer (0.009 SOL); 10% is allocated to Meteora (0.001 SOL).
- 20% of gross DBC trading fees go to Meteora; the remaining 80% is split equally, giving 40% of gross fees to the creator and 40% to the partner.

A referral reward must be calculated only from WELP's own eligible partner share after it is actually collected and reconciled. It must never be calculated from:
- The creator's 40% share.
- Meteora's 20% protocol share.
- The full trading volume or token market cap.
- Unclaimed accrued fees.
- Token price changes, wallet balances or paper gains.
- PoolConfig rent, transaction fees or creator funds.

For clarity, the referral must not modify Meteora's PoolConfig fee schedule or divert creator funds.

## 4. Example calculation

Suppose WELP actually collects 1.00 SOL of eligible partner revenue from a referred creator during the approved 90-day window.

At the proposed 10% referral rate:
- Eligible WELP partner revenue: 1.00 SOL.
- Referral share: 0.10 SOL.
- WELP retains before its own operating costs: 0.90 SOL.

This is arithmetic only. It does not predict that a creator will generate 1 SOL or that fees will accrue or be collected.

## 5. Attribution rules

Before a referred creator is accepted:
- Record the referrer's public account/partner identity.
- Record the referred creator's public project identity.
- Record the date and source of the introduction.
- Ask the creator to confirm the referral source.
- Record the agreed rate, duration and terms.
- Check for duplicate or self-referrals.

First documented, creator-confirmed introduction is the proposed default. Existing active prospects, self-referrals, duplicate accounts, impersonation, fraudulent projects and referrals created through spam are not eligible.

## 6. Partner conduct

Partners must:
- Disclose that they may earn referral compensation.
- Make only approved, truthful product claims.
- Describe the product boundary accurately: the first Mainnet creator launch and atomic first-buy receipt is recorded for 18 December 2026, while broader wallet/device and standalone trade checks remain open. Verified-pool DBC buys/sells and original-creator DBC fee claims are enabled with eligibility checks; partner DBC trading-fee claims are enabled for the configured WELP partner wallet across verified, non-migrated pools, with separate pool-creation claims for that same wallet; WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target, with zero unlocked or vesting allocation. Those settings describe the config, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Meteora documents additional conditional keeper rules that WELP has not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md for the full evidence boundary.
- Explain token and trading risks.
- Follow X, Telegram, Discord and other platform rules.
- Respect opt-outs and community moderation rules.

Prohibited:
- Guaranteed profit or token-price claims.
- Fake testimonials, fake volume, fake holders or fabricated launch results.
- Undisclosed paid endorsements.
- Wash trading, artificial activity or coordinated market manipulation.
- Impersonation, phishing or misleading wallet links.
- Claims that Devnet transactions are Mainnet launches.
- Claims of permanent LP lock without actual position/escrow verification.

## 7. Reconciliation and controls

Before a payout:
1. Identify the referred creator and eligible pool/config.
2. Verify the correct partner fee-claimer address.
3. Match actual on-chain claim/receipt evidence.
4. Calculate eligible WELP partner revenue only.
5. Apply the accepted rate and 90-day window.
6. Review duplicates, reversals and any dispute.
7. Record approval and payment transaction reference.

Do not mark accrued fee telemetry as paid revenue. Maintain an auditable ledger with source signatures and reconciliation dates. Restrict access to personal and financial information.

## 8. Approval gates before launch

Do not activate this programme until:
- Mainnet partner fee accrual and collection are enabled and independently verified.
- The creator-specific PoolConfig and attribution path are defined.
- Finance can reconcile actual receipts without relying on UI estimates.
- The written partner agreement and required tax/legal disclosures are reviewed.
- Payout currency, minimum, fees, timing, dispute handling and termination terms are fixed.
- Referral attribution and payout calculations have tests.

Until those controls exist, use non-financial introductions and discovery calls only. Do not promise a commission.
