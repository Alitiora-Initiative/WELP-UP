# WELP-UP production audit — 20 December 2026

**Scope:** public Production alias, live read APIs, current GitHub main, Vercel deployment metadata, selected UI routes, security/release documentation and CI records.

This is an audit snapshot, not a formal penetration test, independent smart-contract audit or on-chain accounting opinion.

## Latest Production release verification — 20 December 2026, 16:27 UTC

The latest reviewed source is merged to `main` and is serving the Production alias.

- **PR #182:** [Fix Mainnet readiness messaging and token metadata fallback](https://github.com/Alitiora-Initiative/WELP-UP/pull/182), merged.
- **Release SHA:** `d46819cbdead1abb92b34673fe1483b8ddd2b581`.
- **Vercel Production deployment:** `dpl_8Q4xBmVLmvdXofM7LBz5DKJgc2ru`, state `READY`, source branch `main`.
- **Aliases:** `welpup.fun`, `welp-up.vercel.app`, and `welp-up-jolse.vercel.app`.
- **CI:** post-merge run [50647675679](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/50647675679) completed successfully.
- **GET /api/status:** HTTP 200; `releaseSha` equals the deployed SHA; Mainnet creator claims are enabled; general partner claims are disabled; the exact single-pool admin pilot is enabled; Mainnet DAMM v2 migration and LP claims are disabled.
- **GET /api/pools:** HTTP 200; `operational`; Helius cursor pagination complete; `scanErrors: []`; the discovered WELP pool now returns a token name, symbol and image.
- **Runtime errors:** the Vercel error-cluster query reported no runtime errors in the preceding 24 hours. Individual runtime-log retrieval is not available for a full hour on the Hobby plan; this is a log-retention limitation, not evidence of an error.
- **First Mainnet creator launch:** the 18 December 2026 atomic creator-launch + first-buy receipt is exposed by the live status endpoint. It proves that transaction only, not every wallet/device combination or standalone buy/sell reliability.

| Feature | Live Production state |
|---|---|
| Original creator DBC fee claims | Enabled for the original creator of each verified, non-migrated WELP pool |
| General WELP partner fee claims | Disabled |
| Exact single-pool partner admin pilot | Enabled |
| Mainnet DAMM v2 migration | Disabled |
| Mainnet DAMM v2 LP claims | Disabled |

The pool directory is intentionally read-only for transaction submission. Its blockers now distinguish creator claims from partner claims and no longer say that the first Mainnet launch receipt is absent.

## Main branch follow-up — 20 December 2026, 16:40 UTC (not yet Production-deployed)

PR #183 ([Fix stale Mainnet readiness and explicit DAMM LP claims gate](https://github.com/Alitiora-Initiative/WELP-UP/pull/183)) has been merged to `main` at source SHA `932e702a41be1247ef0c1ef8ba76a7f0f559315f`. Its pull-request CI passed, including Secret Scanning, lint, typecheck, the transaction/protocol regression suites, product/accessibility contract tests, Vercel deploy-gate tests and the Next.js production build.

The follow-up corrects the stale `/api/pools` transaction-blocker wording and adds an explicit `mainnetDammV2LpClaimsEnabled: false` field to `/api/status` plus `dammV2LpClaimsEnabled: false` to the compatibility API. The Production smoke test now asserts that both Mainnet DAMM migration and LP claims remain disabled.

**Important release boundary:** this source follow-up is merged but is not yet deployed. The live alias still serves SHA `d46819cbdead1abb92b34673fe1483b8ddd2b581` from deployment `dpl_8Q4xBmVLmvdXofM7LBz5DKJgc2ru`. Therefore the old pool-directory blocker text is still present in the live `/api/pools` response, and the explicit LP-claims flag is not yet exposed by the live status endpoint. Publish the merged `main` source only through the manual Production workflow, then repeat the live API and deployment-SHA checks.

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
