# WELP UP fees and treasury

**Status:** policy design and provider-integration documentation. Do not treat this document as evidence of live treasury revenue.

## Proposed WELP protocol fee

The design describes a 0.50% (50 bps) fee on gross input for swaps executed through a WELP-controlled, fee-enforcing on-chain instruction. At collection, the proposal credits the treasury; after a minimum 14-day epoch it distributes 60% of eligible new fee inflows to the developer/operator and retains 40% as protected reserve.

This mechanism is not currently active in production. Anchor source does not establish a verified deployed swap instruction that atomically collects the fee. No fee receipt or epoch distribution should be claimed without an on-chain transaction and reconciled account state.

## Jupiter referral fee

The web order route supports a separate server-configured Jupiter referral account and fee basis-point value. It refuses to return a signable order if the referral configuration is missing or invalid, or if the Jupiter response does not reflect the configured fee. The connected wallet signs the order.

A Jupiter referral fee is not the proposed WELP protocol fee. It does not call WELP's Anchor treasury, does not implement the 60/40 epoch distribution and does not prove revenue reached the published developer recipient.

## Limits

- WELP can only enforce an on-chain fee on instructions that actually invoke a WELP fee-enforcing program.
- WELP cannot tax arbitrary wallet transfers or DEX swaps routed directly through unrelated programs.
- Do not accept a browser-provided fee destination or allow a caller to redirect a fee.
- Do not display estimated claimable earnings as a real balance.
- No vault/treasury deposit or claim control should be enabled unless the underlying instruction is deployed, independently reviewed and reconciled.

## Release requirements

Use RELEASE_GATES.md for account, CPI, idempotency, token-program, arithmetic, epoch, event and independent security requirements.
