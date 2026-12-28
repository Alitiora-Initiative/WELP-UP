# WELP UP creator outreach playbook

**Release boundary — 28 December 2026:** the expanded Mainnet partner trading-fee claim permission is in the reviewed source branch and is pending CI, merge and an explicitly approved protected Production deployment. Do not describe it as live on `welpup.fun` until `/api/status` reports the new deployed release SHA and role-specific flags.

Use this playbook for individual, relevant conversations. It is not permission to scrape contact lists or send bulk unsolicited messages.

## 1. The research rule

Before contacting someone, check:
- Their account or community is genuine and active.
- They are actually involved in a project or community.
- Their public content suggests a relevant launch or creator need.
- The message can refer to one real detail about their work.
- The channel permits outreach.

Do not infer private details, misrepresent a relationship or use multiple accounts to get around a block. Stop when the person declines.

## 2. First message — X or Telegram

Hi [public name] — I saw your work on [specific project/community detail]. I'm building WELP UP, a Solana launchpad project around Meteora DBC, with a focus on creator-controlled launch settings and clear fee disclosures.

We're speaking with a small group of creators to validate the live, quote-first Mainnet launch flow and learn what should be proven before broader rollout. Would it be useful if I sent you a short product overview and the current limitations? No wallet connection or payment needed for that conversation.

## 3. Short version

Hey [name], I noticed [specific project detail]. I'm building WELP UP for Solana creators who want to understand their launch settings, anti-sniper schedule and fee split before launch. Creator-owned Mainnet PoolConfig setup and the atomic DBC pool-plus-first-buy flow have a confirmed receipt dated 18 December 2026; broader wallet/device and standalone swap verification remain open. We're recruiting creators for feedback and readiness sessions. Open to a short overview?

## 4. If they reply "send details"

Thanks. WELP UP is built around Meteora Dynamic Bonding Curve. The documented profiles are Blitz (18 SOL initial / 35 SOL graduation FDV, creator-selected supply up to one billion) and Titan (28 SOL initial / 85 SOL graduation FDV, fixed one-billion supply). Both support 6–9 base decimals.

The anti-sniper schedule starts at 99%, with a creator-selected 1–5 minute duration, linear or exponential decay, and an ending-fee cap selected from 1% to 5%. The selected cap is enforced against the actual Meteora SDK schedule and is shown before approval.

Creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled after live quotes, exact-message simulation, explicit Wallet Standard approval and on-chain read-back. The first Mainnet creator launch and atomic first-buy receipt was confirmed on 18 December 2026; broader wallet/device and standalone buy/sell verification remain open. The partner-only `/admin` page is a read-only receipt and expense record for the already finalized, immutable shared Blitz and Titan configs; neither may be initialized again. Verified-pool DBC buys/sells are enabled; creator fee claims are limited to each pool's original creator; partner trading-fee and pool-creation claims are enabled for the configured WELP partner wallet across verified pools. WELP's DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target; this is configuration, not proof of a migrated DAMM v2 position. Meteora's published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools, while WELP's custom Blitz/Titan thresholds differ. Other conditional keeper eligibility has not been verified for these pools. WELP's own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification.

What are the three things you would most want to control or verify before using a launchpad?

## 5. Ask for a discovery call

Would you be open to a 20–30 minute call this week? I'd like to understand your community, how you plan launches today and what would make a launchpad genuinely useful. I'll distinguish what is enabled in code, what still needs a successful real-device launch test, and what remains disabled.

## 6. Follow-up sequence

### Follow-up 1 — after 3–4 days

Hi [name], just following up once in case this got buried. I'm speaking with creators while validating WELP's quote-first Mainnet launch flow and the evidence needed before broader rollout. If launch tooling isn't relevant to you right now, no problem.

### Follow-up 2 — after another 5–7 days

One useful detail from our side: WELP makes the anti-sniper schedule and fee split part of the launch-readiness discussion. The schedule starts at 99%, so we want creators to consider the buyer experience carefully rather than treating it as a marketing feature. Happy to send the written breakdown if useful.

### Close the loop

I'll close the loop here so I don't keep interrupting you. Thanks for your time, and best of luck with [project/community].

Do not continue contacting a person who asks not to be contacted.

## 7. Message to a community administrator

Hi [name] — I help build WELP UP, a Solana/Meteora DBC launchpad project. I'm not asking to post promotions in your group. I'd like to ask whether you would be open to a short conversation about what community owners need from token-launch infrastructure, including fee transparency and launch configuration. The first Mainnet creator launch and atomic first-buy receipt is recorded for 18 December 2026. Verified-pool DBC buys/sells are enabled within eligibility checks; original creators can claim their own DBC fees and the configured WELP partner wallet can claim partner trading fees and pool-creation allocations across verified pools, while WELP-managed migration submission and DAMM v2 position-fee claims remain disabled; WELP's DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target; this is configuration, not proof of a migrated DAMM v2 position. Meteora's published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools, while WELP's custom Blitz/Titan thresholds differ. Other conditional keeper eligibility has not been verified for these pools. WELP's own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification. This is a product-feedback conversation, not a request to buy a token. Are conversations like this welcome?

## 8. Message to a potential ecosystem partner

Hi [name] — I'm reaching out because [specific reason their work overlaps]. WELP UP is building creator-focused Solana DBC launch tooling. We're looking for feedback and potential education/community partners, not paid volume or guaranteed promotion. Would you be open to comparing notes on creator onboarding and transparent launch disclosures?

Disclose any compensation or referral arrangement before a partnership begins.

## 9. Public X post

We're building WELP UP for Solana creators who want to understand launch settings before a token goes live.

Blitz and Titan profiles. Creator-selectable anti-sniper decay. Clear fee economics. On-chain verification as a release requirement.

We're speaking with a small first group of creators to learn what launch infrastructure should make easier — and what it must prove.

The first Mainnet creator launch and atomic first-buy receipt is recorded for 18 December 2026. Broader wallet/device and standalone swap verification remain open. Verified-pool DBC buys/sells and original-creator fee claims are enabled. The configured WELP partner wallet has a separately reviewed source update for partner trading-fee and pool-creation claims across verified pools; this update is pending CI, merge and protected Production release. WELP-managed manual DAMM v2 migration submission / position-fee claims remain disabled. Keeper eligibility for WELP’s custom WSOL thresholds is unconfirmed; configured lock allocation is not proof of a migrated position. We're looking for feedback, not asking anyone to buy a token.

## 10. Discovery call structure

1. Ask what the creator is building and why now.
2. Ask how they currently plan a token launch.
3. Ask what went wrong or was unclear in prior launches.
4. Ask how they explain supply, allocation, authorities and fees to their community.
5. Ask how they would evaluate the 99% opening anti-sniper fee.
6. Ask what evidence they need before trusting a launch workflow.
7. Show only the relevant current WELP screens and documentation.
8. State current release limits.
9. Agree one next step and date.
10. Record consent before any public quote or case study.

## 11. Qualification questions

A prospect is qualified only when most answers are clear:
- Do they control or represent an existing community?
- Is there a real token or community use case?
- Can they explain their token supply and allocation?
- Are they willing to disclose token authorities and launch fees?
- Do they understand that buyers can lose all funds?
- Do they understand that a first creator launch receipt exists, while broader wallet/device and standalone trade checks remain open; partner claims are available only to the configured partner wallet on verified pools? WELP's DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target; this is configuration, not proof of a migrated DAMM v2 position. Meteora's published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools, while WELP's custom Blitz/Titan thresholds differ. Other conditional keeper eligibility has not been verified for these pools. WELP's own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification.
- Do they have a real decision-maker available?
- What is the next decision date?

## 12. Outreach metrics

Track messages sent, replies, positive replies, calls booked, calls completed, qualified prospects, pilot candidates and opt-outs.

A high reply rate is not success if no qualified creators progress. Review the actual words and objections from replies each week. Prioritise respectful, relevant outreach over message volume.
