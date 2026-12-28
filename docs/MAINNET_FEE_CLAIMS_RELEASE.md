# Mainnet DBC and platform fee-claim release

**Current production:** deployed 28 December 2026 at source SHA `9478c4be55c9ee56755af94e4074e3c600b67df1`.  
**Protected release workflow:** [#52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840) — completed successfully.  
**Production API:** `/api/status` returned HTTP 200 with separate creator, platform pool-creation and general partner-trading claim flags. `/api/pools` returned HTTP 200 and a complete operational scan at the final verification. One earlier RPC rate-limit response produced a fail-closed 503 and recovered on retry.  
**Claims submitted during this release verification: none.**

## 1. Read this distinction first

WELP has three different fee/claim permissions. Do not merge them into one generic “partner claims” setting.

| Claim type | What it represents | Who can initiate it | Current Mainnet status |
|---|---|---|---|
| Original-creator DBC trading fees | Creator allocation accrued from DBC swaps | Original on-chain creator for that verified pool | Enabled for verified, non-migrated WELP pools |
| WELP platform pool-creation fee | WELP's partner allocation from the 0.01 SOL pool-creation fee | Configured `PARTNER_FEE_CLAIMER` only | Enabled across verified WELP pools; manual only |
| WELP partner DBC trading fees | Partner allocation accrued from DBC swaps | Configured WELP partner fee-claimer | Globally disabled, except exact one-pool admin pilot |

Enabling platform pool-creation claims does **not** enable global partner DBC trading-fee claims. The source flags and RPC policy remain separate.

## 2. Pool-creation fee allocation

The verified WELP configuration uses a 0.01 SOL DBC pool-creation fee:

| Recipient | Share | Amount |
|---|---:|---:|
| WELP platform fee-claimer | 90% | 0.009 SOL |
| Meteora protocol | 10% | 0.001 SOL |
| Total | 100% | 0.01 SOL |

The WELP 0.009 SOL share is the platform's pool-creation allocation. It is not creator trading revenue. The configured public fee-claimer address is:

`Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr`

The partner pool-creation claim state is recorded independently for each pool. At the 28 December final live scan, pool `Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ` reported `partnerPoolCreationFeeClaimed=false`; the WELP 0.009 SOL share therefore remained unclaimed at that read. No claim was submitted during verification. Re-read the on-chain flag before acting.

## 3. Creator DBC trading-fee claims

The creator claim is authorised by the original creator address stored in the live DBC pool. The connected wallet must be that creator. The server independently verifies:
- The request refers to a pool and mint in the fully discovered verified WELP directory.
- The DBC program owns the pool account and its decoded state matches the expected PoolConfig.
- The connected payer is the live on-chain creator.
- The pool is still in the DBC claim lifecycle and has not migrated.
- The requested quote-token amount is positive and within the live claimable amount.
- The requested transaction matches the exact Meteora SDK instruction rebuilt by the server-side policy.

The claim path simulates the reviewed message, validates the signed transaction message where required, confirms the signature, and verifies the resulting balance/state. A browser-side role check is not sufficient by itself. The server does not possess the creator's wallet key and cannot sign for that creator.

DBC creator claims stop being available through the DBC claim path after graduation. Any post-graduation DAMM v2 position-fee collection requires a separate integration.

## 4. Platform pool-creation claims

`MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED` is enabled. The server policy permits this action only when:
- The claim type is exactly `partner_creation`.
- The payer is exactly `PARTNER_FEE_CLAIMER`.
- The pool/config/mint belongs to the complete verified WELP directory.
- The decoded PoolConfig has the expected partner fee-claimer and configured pool-creation fee.
- The WELP partner creation-fee allocation has not already been claimed.
- The exact Meteora SDK partner pool-creation claim instruction matches the action-specific policy.

The Rewards page is public/read-only for visitors. Only the configured platform wallet receives the claim action. Every claim is manual: WELP displays the amount, destination, fee/rent and simulation result; the platform wallet reviews and signs in its own wallet. There is no automatic periodic claim, server signer or background SOL transfer.

## 5. General partner DBC trading-fee claims

`MAINNET_DBC_FEE_CLAIMS_ENABLED` remains `false`. The existing one-pool admin pilot remains separately scoped to the exact recorded WELP partner wallet, pool and mint. Do not use the platform creation-fee flag to widen this trading-fee permission. Any global partner trading-fee rollout requires its own source review, adversarial tests, explicit release approval and production verification.

## 6. Rewards ledgers and accounting

The Rewards page separates:
- A public read-only WELP platform pool-creation-fee ledger.
- A creator-specific DBC trading-fee ledger, visible for pools whose original on-chain creator matches the connected wallet.
- A top creator ranking derived from the verified fee dataset, only when pool and config discovery are complete.

Incomplete RPC pagination or config discovery must fail closed. Do not show partial balances, claims or rankings as complete.

Current accrued creator/partner balances are direct values read from DBC PoolState. The lifetime creator/partner allocations shown by the dashboard are derived from the cumulative DBC trading-fee metric and the percentage decoded from the PoolConfig. Meteora rounds splits at per-swap lamport precision; therefore a lifetime split calculated from the aggregate can differ from the accumulated creator and partner values by a few lamports. Derived lifetime values must be labelled estimates, not exact event-level claim totals.

WELP does not store a separate off-chain claim-event database. The chain is the source of truth; Explorer links expose wallet and pool transaction history. A cumulative fee metric is not an event-by-event history.

## 7. Transaction construction and relay boundary

- The dedicated Mainnet fee-claim RPC policy governs this path and does not inherit the DBC buy/sell allowlist.
- The transaction is built with the pinned Meteora SDK; no invented SDK methods or custom substitute claim instructions are permitted.
- The server independently checks program IDs, instruction discriminator/data, account addresses, signer and writable privileges, fee payer and transaction message.
- Unexpected instructions, unknown programs, wrong accounts, additional signers or unapproved message contents are rejected.
- Wallet Standard `signTransaction` is required where WELP must inspect the signed bytes. Sign-and-send-only wallet capability is not enough for this policy.
- The user must inspect the claim proceeds, destination, source pool, network fee, rent/refund, net debit/funding gap and quote expiry before signing.
- After signing, WELP verifies the signature/receipt and resulting balance. A timeout or ambiguous RPC response is not proof of failure; inspect the exact signature before retrying.

## 8. Read-only claim readiness check

From a trusted environment with the existing server-side `HELIUS_API_KEY` configured:

```powershell
npm run launchpad:mainnet:claims-check
```

Or use `.github/workflows/mainnet-fee-claims-check.yml`.

The checker inspects Mainnet genesis, complete pool discovery, relevant pool/config state, fee metrics, SDK-built eligible claim instructions and simulation/cost readiness. It has no user keypair, wallet signer or broadcast path. A passing simulation is not a claim, receipt or authorisation to submit a claim.

## 9. Current release checks

- [x] Creator fee claims enabled for original creator of a verified, non-migrated WELP pool.
- [x] WELP platform pool-creation claims enabled for the configured platform wallet across verified pools.
- [x] Partner trading-fee claims remain globally disabled except the exact one-pool pilot.
- [x] Dedicated claim policy checks the exact SDK-built transaction and role-specific signer/amount.
- [x] Directory fails closed on incomplete cursor pagination/config discovery.
- [x] Rewards separates platform and creator ledgers and hides dependent data on incomplete scans.
- [x] Manual wallet signature required; no automatic claim or server signing.
- [ ] Complete broader creator-claim verification across multiple independent creator wallets/pools, including successful wallet-approved claim receipts and negative cases.
- [ ] Record a confirmed platform pool-creation claim receipt and destination-balance reconciliation.
- [ ] Build and separately verify DAMM v2 position/escrow fee claims before enabling post-graduation rewards.

## 10. Production evidence — 28 December 2026

- Protected workflow [#52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840) completed successfully.
- Vercel deployment `dpl_Y4ZHuiwwGrEoic19zdWigtp7A22z` reached READY and serves `welpup.fun`.
- Deployed source SHA is `9478c4be55c9ee56755af94e4074e3c600b67df1`.
- `/api/status` returned HTTP 200 and separate creator/platform/partner claim flags.
- `/api/pools` returned HTTP 200, operational, one verified pool, complete cursor pagination/config discovery and no scan errors at the final check.
- An earlier read returned 503 after a Helius rate limit; the API correctly failed closed. A later retry recovered.
- The platform pool-creation share on the one live pool remained unclaimed at the final read; no claim signature was submitted during the release check.

See [current production status](CURRENT_PRODUCTION_STATUS_2026-12-28.md), [release gates](RELEASE_GATES.md) and [the detailed whitepaper](../WHITEPAPER.md).
