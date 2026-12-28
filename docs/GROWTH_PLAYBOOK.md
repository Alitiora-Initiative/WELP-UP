# WELP UP creator growth playbook

**Release boundary — 28 December 2026:** the expanded Mainnet partner trading-fee claim permission is in the reviewed source branch and is pending CI, merge and an explicitly approved protected Production deployment. Do not describe it as live on `welpup.fun` until `/api/status` reports the new deployed release SHA and role-specific flags.

**Owner:** WELP UP founding team  
**Purpose:** Acquire the first qualified creators, turn successful pilots into repeat customers, and build distribution without depending on paid advertising.  
**Status:** The first Mainnet creator launch and atomic first-buy receipt was confirmed on 18 December 2026. Mainnet DBC buys and sells are enabled for verified, non-graduated WELP pools; original creators can claim eligible DBC trading fees from verified, non-migrated WELP pools. Partner DBC trading-fee claims are enabled for the configured WELP partner wallet across verified, non-migrated pools. DBC PoolConfigs target DAMM v2 and encode the 50/50 permanent-lock allocation, but WELP’s custom WSOL thresholds do not match Meteora’s published standard 10 SOL keeper row. Other conditional keeper eligibility is unverified. WELP manual migration submission and integrated DAMM v2 position-fee claims remain disabled; see docs/RELEASE_GATES.md. Broader wallet/device and standalone buy/sell certification remain separate checks.

## 1. The strategic decision

Do not try to outspend established Solana launchpads or compete for every memecoin trader. Start with creators who already have a real community and need a more configurable, transparent launch process.

The first customer is not a random wallet. It is a creator or community operator who:
- Has an existing audience that can be reached directly.
- Has a clear token/community purpose and can explain it.
- Is willing to disclose token supply, allocation, authorities, fees and risks.
- Wants to understand the launch mechanics before asking followers to participate.
- Will test the product, provide feedback and return if the experience works.

The first business proof is three independent creators completing a qualified pilot and at least one returning for another launch or continuing partnership. Follower counts alone are not proof of demand.

## 2. Current product truth — do not overpromise

As of the current repository release:
- WELP is a Solana Meteora Dynamic Bonding Curve interface.
- The live application is pinned to Solana Mainnet.
- Both partner-owned Blitz and Titan Mainnet PoolConfigs are initialized and verified; Admin displays their finalized receipts and itemized costs and permanently locks both setup controls.
- Titan is also finalized. Neither shared partner tier can be initialized again; any creator-specific PoolConfig is a separate creator-owned account and flow.
- Creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled in code; one Trust Wallet Mainnet creator launch and atomic first-buy receipt was confirmed on 18 December 2026. Additional wallet/device combinations and standalone buy/sell receipts remain to be tested.
- Mainnet DBC buys/sells are enabled within verified-pool rules; creator DBC fee claims require the original creator wallet; partner trading-fee and pool-creation-fee claims require the configured WELP partner wallet across verified pools. DBC PoolConfigs target DAMM v2 with a 50/50 permanent-lock allocation, but automatic keeper eligibility is unconfirmed for WELP’s custom WSOL thresholds; WELP manual migration and integrated position-fee claims remain disabled.
- The creator metadata workspace can prepare metadata; it does not mean a token or pool has been launched.
- Historical Blitz and Titan Devnet lifecycle evidence is test evidence, not Mainnet launch proof.
- DAMM v2 migration and permanent LP locking are not proven by a configured percentage. Actual position and escrow state must be decoded.

Therefore, the first campaign remains a **founding creator discovery programme** while the first creator-owned Mainnet launch is tested. Do not market the code path as proven until a real device has completed the flow and the signature, pool, mint supply, decimals and revoked mint/freeze authorities have been independently read back. Never accept payment for a feature that the live deployment has not verified.

## 3. Positioning

### One-sentence positioning

WELP UP is a creator-focused Solana launchpad project built around configurable Meteora bonding-curve launches, transparent fee mechanics and on-chain evidence.

### Core promise

Help a creator understand and prepare a more controlled token launch — with its supply, launch profile, anti-sniper schedule and fee economics clearly explained before any wallet approval.

This is a process promise, not a promise of price appreciation, trading volume, safety from loss or successful graduation.

### The value equation

Increase the value of the offer by improving four things:

1. **Desired outcome:** a creator understands the launch settings and has a launch plan their community can inspect.
2. **Confidence:** show actual configuration values, Devnet receipts, public code, transaction simulations and on-chain read-back where available.
3. **Time to clarity:** offer one direct launch-readiness session instead of making a creator decipher protocol documentation alone.
4. **Effort required:** provide a clear checklist, settings comparison, launch communications pack and a single point of contact.

Never inflate confidence with fake audits, fake volume, fabricated testimonials or guaranteed outcomes.

## 4. The founding offer

Name: **WELP Founding Creator Launch-Readiness Programme**

For the first cohort, offer:
- A 30-minute creator discovery and launch-readiness call.
- A written Blitz-versus-Titan comparison based on the creator's stated needs.
- A review of supply, decimals, fee settings and anti-sniper trade-offs.
- A plain-language breakdown of the current fee split and transaction boundaries.
- A community communications checklist covering token risks and launch mechanics.
- A product walkthrough using only features that are currently available.
- Priority feedback channel while the creator workflow is being completed.

The initial offer is an educational and preparation service. It does not include a guaranteed token launch, trading liquidity, buyers, market making, price support, financial return, security audit or permanent liquidity lock.

Capacity: target a first cohort of up to five creators because the team is providing direct support. Do not advertise a false countdown or artificial scarcity. Change the cohort size only when support capacity changes.

### Call to action

"Tell us about your community and the token you are considering. We'll review the launch requirements with you and show what WELP can currently verify. No wallet connection or payment is needed for the discovery call."

## 5. Who to target first

### Priority A — community-owning creators

Examples: established Telegram community owners, niche online communities, creators with an active X audience, builders with an existing user community.

Why first: they can reach their own audience and provide direct feedback without WELP buying traffic.

### Priority B — repeat token creators

Look for people who can explain prior launches, what they learned, which launch mechanics disappointed them and what they want to change. Qualify their conduct and disclosures rather than judging only by follower count.

### Priority C — Solana educators and tooling partners

People who explain wallets, token mechanics, analytics and community operations can provide feedback and introductions. Treat them as educators or distribution partners, not as paid endorsers unless there is a written, disclosed agreement.

### Do not target

- People asking for guaranteed returns, price support or wash trading.
- Creators who refuse to disclose supply, allocations, authorities or fee mechanics.
- Impersonators, phishing operators, stolen-account promoters or projects using misleading brand names.
- People asking WELP to fake volume, holders, testimonials, audit status or LP locks.
- Projects whose main plan is to pay for spam or manipulate trading activity.

## 6. Acquisition funnel

Track each stage separately:

1. **Identified prospect:** a relevant public creator or community with a legitimate contact route.
2. **Qualified prospect:** has an existing reachable community, a defined project and willingness to disclose launch details.
3. **Conversation started:** prospect replies and agrees to hear more.
4. **Discovery completed:** requirements, risks and timing are documented.
5. **Pilot candidate:** product fit is real and missing release gates are understood.
6. **Pilot completed:** a controlled demo or later approved live workflow is completed and reviewed.
7. **Active creator:** creator uses a released feature for a real project.
8. **Repeat creator:** creator returns for another project or renews a documented partnership.

A waitlist signup is not a customer. A Devnet test is not a Mainnet launch. A displayed accrued fee is not collected revenue.

## 7. Four-hour founder growth routine

Use a repeatable routine five days per week:

| Activity | Daily time | Output |
|---|---:|---|
| Prospect research | 45 min | 5 relevant, individually checked prospects |
| Personalised outreach | 75 min | 5 thoughtful first messages or follow-ups |
| Discovery and follow-up | 60 min | Calls, replies and written next steps |
| Useful content | 40 min | One short educational post or demo clip |
| Pipeline review | 20 min | Update statuses, objections and next action |

Do not automate mass unsolicited DMs. Personalise messages, respect community rules and stop contacting anyone who opts out.

## 8. First 30 days

### Days 1–7: make the offer clear
- Publish a plain-language product description and current release limitations.
- Prepare a truthful Blitz/Titan comparison and fee explainer.
- Record a short screen walkthrough using real data or clearly labelled Devnet test data.
- Set up the creator prospect tracker.
- Identify the first 25 relevant prospects.

### Days 8–14: learn from creators
- Send individual messages to selected creators.
- Aim for five useful discovery conversations; this is a target, not a forecast.
- Record what creators do not understand about token launches and fees.
- Update the offer from repeated objections.
- Invite suitable creators to the founding cohort.

### Days 15–21: demonstrate and refine
- Run controlled Devnet walkthroughs where appropriate.
- Show supply, decimals, fee scheduler and wallet approval boundaries.
- Capture product feedback with permission.
- Resolve onboarding issues before asking anyone to use Mainnet.

### Days 22–30: decide whether to scale
- Review the number of qualified prospects, completed calls and pilot candidates.
- If there is no strong interest, interview more creators before buying ads.
- Proceed to real Mainnet creator onboarding only after all required transaction, security, wallet, deployment and fee-claim gates pass.
- Ask successful pilot creators for permission to publish a factual case study.

## 9. Content that attracts the right users

Publish education, not hype. Rotate these themes:
- Blitz versus Titan: the actual difference in supply and FDV targets.
- Why migration quote reserve is not the same as FDV.
- What 6, 7, 8 or 9 token decimals mean.
- How a timestamp-based anti-sniper fee decays.
- What a 99% opening fee means to an early buyer.
- How the 20% protocol / 40% creator / 40% partner trading-fee split is configured.
- What Devnet certification proves and what it does not prove.
- How to inspect a Solana transaction before signing.
- Why a migration flag is not proof of permanent LP locking.

Show the full anti-sniper schedule. The configured schedule starts at 99% and allows a creator-selected duration of 1–5 minutes, linear or exponential decay, and a 1%–5% ending-fee cap. The high opening fee is a material buyer cost and must not be hidden or described as harmless.

## 10. Objection handling

**"Why should I use WELP instead of another launchpad?"**  
"Do not switch based on a promise. Let's compare the launch settings, fee disclosures, wallet flow and on-chain evidence against the alternatives you are considering. WELP has a recorded first Mainnet creator launch and atomic first-buy receipt dated 18 December 2026; broader wallet/device and standalone swap checks remain open."

**"Will my token make money?"**  
"No launchpad can promise that. Token prices can fall to zero, liquidity can be limited and buyers can lose their full purchase. WELP does not promise returns or buyers."

**"Is the anti-sniper fee only 1%?"**  
"No. The current schedule starts at 99%. The creator can select a 1–5 minute duration, a linear or exponential decay method and a terminal fee cap from 1% to 5%. Buyers must see the schedule and understand the actual fee before trading."

**"Can I launch on Mainnet today?"**  
"The creator-owned Mainnet config and atomic pool-plus-first-buy flow have a confirmed receipt dated 18 December 2026. That proves the recorded launch only; broader wallet/device and standalone swap checks remain open. Mainnet DBC buys/sells and original-creator fee claims are available within verified-pool rules, while partner trading-fee and pool-creation claims are enabled only for the configured partner wallet on verified pools, and WELP manual DAMM v2 migration submission / position-fee claims remain disabled; keeper eligibility for the custom WSOL thresholds is unconfirmed."

**"Is liquidity permanently locked?"**  
"We do not claim that until the actual migrated position and escrow state and unlock conditions are independently verified on-chain."

## 11. Rules for claims and promotions

Allowed:
- "Built around Meteora Dynamic Bonding Curve."
- "Blitz and Titan configuration targets are documented."
- "The repository contains Devnet lifecycle evidence."
- "The current Mainnet initializer is restricted to the configured partner wallet."
- "A first Mainnet creator launch and atomic first-buy receipt is recorded; broader wallet/device checks remain open."
- "Verified-pool DBC buys/sells are enabled; creators can claim only their own DBC fees, the configured WELP partner wallet can claim partner trading fees and pool-creation allocations across verified pools; DAMM v2 migration and LP claims remain gated."

Not allowed unless independently proven:
- "Audited", "rug-proof", "risk-free", "guaranteed fair launch", "guaranteed liquidity", "guaranteed returns", "permanently locked" or "Mainnet launches are live".
- Fake testimonials, fake users, fake volume, fake token listings or simulated activity represented as real.
- Any statement that a Devnet token is a live Mainnet token.

Disclose any paid promotion, referral commission or material relationship. Follow each platform's rules and obtain appropriate legal advice before operating paid token-promotion or referral programmes.

## 12. Weekly scorecard

Review these every week:
- New prospects researched.
- Individually contacted prospects.
- Positive replies.
- Discovery calls booked and completed.
- Qualified pilot candidates.
- Main objections and feature requests.
- Pilots completed.
- Active creators.
- Repeat creators.
- Verified unique trading wallets after Mainnet trading is enabled.
- Real trading volume after Mainnet trading is enabled.
- Partner fees actually collected on-chain.
- Referral payouts actually made.
- Support time per creator.

Do not optimise for followers or raw waitlist count when qualified conversations and repeat use are flat.

## 13. Scale decision

Do not start paid advertising until all three are true:
1. The creator-owned Mainnet launch path has completed a successful real-device transaction with independent signature, pool and mint read-back; swap and fee-claim releases remain separately gated.
2. At least three independent creators have completed a satisfactory pilot under the released product.
3. WELP can measure real creator activation, unique wallets, trading volume, effective fees, collected partner revenue and support cost.

Scale only the channel that produces qualified creators who actually activate and return.
