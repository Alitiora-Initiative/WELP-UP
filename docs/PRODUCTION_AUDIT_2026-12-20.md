## Latest Production deployment metadata — 20 December 2026, approximately 17:57 EAT

Vercel now reports the Production alias on the latest `main` source. The current deployment metadata is:

- **Release SHA:** `99a5cd0369a0f0c946c611f7fc6a2c7b757e3182`.
- **Deployment:** `dpl_FXDFancjEDoScyWqtDo2ZBNJ2EUU`, state `READY`, source branch `main`, alias `welpup.fun`.
- **Previous release:** `dpl_8Q4xBmVLmvdXofM7LBz5DKJgc2ru` at `d46819c`, superseded.
- **Code history:** PR #182 implemented the metadata fallback and role-specific creator-claim status; PR #183 corrected stale directory blocker wording and added the explicit LP-claims-disabled flag; PR #184 recorded the source-versus-Production release boundary. PR #184 merge commit is the current deployed SHA.
- **Live API verification — 20 December 2026, 17:59 UTC:** `GET /api/status`, `GET /api/meteora-dbc/status` and `GET /api/pools` returned HTTP 200 from Production. `/api/status` reported release SHA `99a5cd0369a0f0c946c611f7fc6a2c7b757e3182`, Mainnet, verified DBC buys/sells enabled, original-creator fee claims enabled, general partner claims disabled, one-pool admin pilot enabled, DAMM v2 migration and LP claims disabled. `/api/meteora-dbc/status` reported both Blitz/Titan configs ready, DBC buy/sell enabled, creator claims true, global partner claims false, one-pool pilot true, migration/LP claims false. `/api/pools` reported `operational`, 1 discovered pool, complete Helius cursor pagination, no scan errors, not truncated. The pool metadata fields are present: `tokenName: Welpup.fun`, `tokenSymbol: WLP`, and a Pinata image URL. No missing token metadata defect was reproduced.

## Current Mainnet product policy

| Feature | Source policy |
|---|---|
| Mainnet creator launches | Enabled, quote/simulation/wallet-approved |
| Verified non-graduated DBC buys/sells | Enabled, quote/simulation/wallet-approved |
| Original-creator DBC fee claims | Enabled for eligible verified, non-migrated WELP pools |
| General WELP partner claims | Disabled |
| Exact one-pool partner admin pilot | Enabled |
| Mainnet DAMM v2 migration | Disabled |
| Mainnet DAMM v2 LP claims | Disabled |

The first Mainnet creator launch and atomic first-buy receipt is recorded for 18 December 2026. Broader standalone trade and wallet/device compatibility remain separate verification items.

## Main branch follow-up — merged and included in the current Production SHA

PR #183 added the explicit `mainnetDammV2LpClaimsEnabled: false` field to `/api/status`, the compatibility API field `dammV2LpClaimsEnabled: false`, corrected the old pool-directory text that falsely described all fee claims as disabled, and extended Production smoke assertions. PR #184 then clarified the merged-source and deployment boundary. The current Vercel deployment SHA includes these merged changes.


## Source hardening merged after the Production snapshot — 20 December 2026

PR #185, [Harden wallet signatures and correct Mainnet release messaging](https://github.com/Alitiora-Initiative/WELP-UP/pull/185), is merged to `main` at `2f9f66124d85d41624b587a3e28833bcb977adc7`.

- Wallet Standard `signAndSendTransaction` now decodes and checks the reviewed legacy transaction before opening wallet approval, requires the connected wallet to be the fee payer, then verifies the returned 64-byte signature cryptographically against the exact message and wallet before WELP accepts it as a valid submission.
- Tests cover valid signatures, malformed signatures, cryptographically invalid signatures, wrong fee payers, Wallet Standard account resolution and uncertain wallet responses.
- Active Safety, Admin and Whitepaper copy now reflects Mainnet creator claims and restricted partner permissions accurately.
- `/api/status` exposes explicit `mainnetClusterActive`, `mainnetDbcAnyFeeClaimsEnabled` and `mainnetDbcPartnerFeeClaimsEnabled` fields. The compatibility endpoint preserves its legacy `feeClaimsEnabled` and adds `anyFeeClaimsEnabled` and `partnerFeeClaimsEnabled` to avoid silently changing old integrations.
- `/api/pools` now de-duplicates repeated transaction-blocker text from multiple ready PoolConfigs.
- PR CI [50660988976](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50660988976) and post-merge main CI [50661125508](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50661125508) passed. Main CI includes lint, typecheck, all listed regression tests, production build, dependency audit and secret scanning.

**Production boundary:** the current Vercel alias still serves deployment `dpl_FXDFancjEDoScyWqtDo2ZBNJ2EUU` at SHA `99a5cd0369a0f0c946c611f7fc6a2c7b757e3182`. PR #185 is merged but not yet deployed. Do not describe the wallet verification or new status aliases as live until the protected manual Production workflow publishes `main` and the release SHA is checked.

## Remaining operational tasks

- Publish merged `main` via the manual Production workflow and verify `/api/status`, `/api/meteora-dbc/status` and `/api/pools` against the new release SHA.
- Run the controlled real-wallet/device test matrix and separate standalone Mainnet buy/sell receipts.
- Enable GitHub `main` branch protection; the branch currently reports `protected: false`, and CODEOWNERS does not enforce review by itself.
- Update the stale GitHub repository description and separately retire or refresh the legacy Base44 presentation.


## Initial audit baseline (superseded by the current release below)

At the time of this review:

- Production alias: welpup.fun.
- Latest READY Production deployment observed: dpl_FE4jaVgYvEUXsHRJ2N6DKGiYtm57 (welp-kotzuz40t-jolse.vercel.app).
- Production source SHA: 7faaceff0aebf632f329d000241ab944d336f054.
- GitHub main SHA at audit start: 8822803420b56acc25f584f7c3f5e1b91471ef91.
- GET /api/status and GET /api/pools returned HTTP 200.
- Mainnet pool discovery reported complete Helius pagination, no scan errors and one discovered WELP DBC pool.
- The returned pool had no indexed name, ticker or image, although the pool and mint were present and its on-chain state was readable.
- The checked 24-hour Vercel runtime-error summary reported no runtime errors.
- The production alias did not yet serve the latest main SHA. The current source and deployed application must be treated as separate releases.

## Current Mainnet transaction scope in source

| Feature | Current source policy | Evidence boundary |
|---|---|---|
| Mainnet DBC buys/sells | Enabled for verified, standard-SPL, non-migrated WELP pools | Quote, exact simulation, wallet signature and read-back required |
| Creator DBC fee claims | Enabled for the original on-chain creator of verified, non-migrated WELP pools | Complete discovery, live authority/fee checks, exact SDK-built transaction, simulation and wallet signature required |
| General WELP partner claims | Disabled | Only the exact single-pool admin pilot is permitted |
| DAMM v2 migration on Mainnet | Disabled | No funded Mainnet migration/position/escrow verification is recorded |
| DAMM v2 LP claims | Disabled | Requires separate migrated-position and escrow/lock verification |

The mainnetDbcFeeClaimsEnabled flag refers to the global partner-claim switch. It must not be used to imply that creator claims are disabled: the source has a separate mainnetDbcCreatorFeeClaimsEnabled flag. Public text now distinguishes the original creator from the WELP partner role.

The first Mainnet creator launch and atomic first-buy receipt is recorded for 18 December 2026. The broader creatorLaunchesEndToEndVerified field remains false because a first receipt does not certify every wallet/device combination, standalone buy/sell behaviour or the complete release. The status API now reports that receipt separately instead of saying no first launch was recorded.

## Changes merged and verified in Production (PR #182) and Main follow-up (PR #183)

- Add a defensive Metaplex MetadataV1 account decoder.
- Keep Helius DAS as the first metadata source, then fall back to the mint's canonical Metaplex metadata PDA when DAS indexing is incomplete.
- Validate the metadata account owner before decoding it.
- Resolve image and metadata IPFS URIs through the existing allowlisted Pinata/IPFS gateway helper; block redirects and cap metadata JSON size and fallback request count.
- Update the discovery, sidebar, rewards metadata and system-status wording to distinguish creator claims, the partner pilot and Mainnet DAMM v2 migration.
- Add a first Mainnet creator-launch receipt record to the status API while leaving broader end-to-end certification false.
- Update release documentation, tests and the Production deployment smoke check to expect the explicit role-specific status.
- Add CODEOWNERS and a branch-protection setup runbook.

PR #182 is merged and its exact commit is deployed to welpup.fun. The live status endpoint reports the same release SHA, and the live pool feed returns token metadata from the new fallback path. PR #183 separately corrects pool-directory blocker copy and adds the explicit LP-claims status flag; those changes are in `main` but await the next manual Production release.

## Remaining account-level work

1. **Branch protection:** a repository ruleset was not found in the GitHub rulesets listing. CODEOWNERS alone does not enforce review. Configure a ruleset for `main` requiring a pull request, one approval, code-owner review, the CI checks, stale-review dismissal, resolved review threads, no force-push and no branch deletion. The connected GitHub integration cannot change repository administration settings; the setup runbook is `docs/BRANCH_PROTECTION.md`.
2. **GitHub repository description:** the repository's description still refers to the older market-research/Jupiter console. The connector available here can read repository metadata and update files/PRs but cannot edit the repository description.
3. **Legacy Base44 surface:** the older `welp-vault-prime.base44.app` presentation is a separate hosted project, outside this GitHub repository and Vercel project. It must be updated or retired separately; this repository connection cannot safely publish changes to it.
4. **Broader wallet/device verification:** the first Mainnet creator-launch receipt is recorded, but standalone buy/sell tests and a matrix of independent wallet/device combinations are not certified by that receipt. Complete the controlled tests before describing broad compatibility.
5. **Mainnet DAMM v2:** keep migration and LP claims disabled. A successful Devnet migration is not Mainnet evidence. A Mainnet release needs a quote-first, simulated, wallet-signed migration, uncertain-submission recovery, verified DAMM v2 pool, both position NFTs, escrow ownership, exact LP amounts and lock/unlock conditions before the UI may claim permanent liquidity locks.

## What this audit does not claim

- It does not claim that Mainnet DAMM v2 migration is enabled or safe to submit.
- It does not claim that general WELP partner fee claims are open.
- It does not claim that every wallet/device combination or every standalone trade path has passed independent verification.
- It does not claim an independent security audit or a physical-device compatibility certification.


## Additional migration-policy audit finding (20 December 2026)

The earlier release notes conflated the WELP application’s manual migration/LP-fee-claim switches with the on-chain DBC PoolConfig destination and Meteora’s independent Mainnet keeper. The verified WELP configs do select DAMM v2 and encode the intended 50/50 permanent-lock allocation. However, Meteora’s current published keeper guide lists an exact 10 SOL threshold for standard WSOL pools; WELP’s Blitz/Titan thresholds differ, and the additional conditional keeper rules are not verified for WELP pools. Consequently, automatic keeper migration must be labelled unconfirmed. WELP does not submit its own Mainnet migration transactions or expose a DAMM v2 position-fee claim flow. The current Mainnet pool feed has no migrated WELP pool or resulting position NFTs/escrows to inspect. The implementation PR separates these states in the API, Liquidity page, safety/status copy and regression tests. See [Meteora DBC keeper documentation](https://docs.meteora.ag/developer-guides/dbc) and [Release Gates](RELEASE_GATES.md).
