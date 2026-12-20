# WELP-UP production audit — 20 December 2026

**Scope:** public Production alias, live read APIs, current GitHub main, Vercel deployment metadata, selected UI routes, security/release documentation and CI records.

This is an audit snapshot, not a formal penetration test, independent smart-contract audit or on-chain accounting opinion.

## Verified Production baseline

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

## Changes prepared on this branch

- Add a defensive Metaplex MetadataV1 account decoder.
- Keep Helius DAS as the first metadata source, then fall back to the mint's canonical Metaplex metadata PDA when DAS indexing is incomplete.
- Validate the metadata account owner before decoding it.
- Resolve image and metadata IPFS URIs through the existing allowlisted Pinata/IPFS gateway helper; block redirects and cap metadata JSON size and fallback request count.
- Update the discovery, sidebar, rewards metadata and system-status wording to distinguish creator claims, the partner pilot and Mainnet DAMM v2 migration.
- Add a first Mainnet creator-launch receipt record to the status API while leaving broader end-to-end certification false.
- Update release documentation, tests and the Production deployment smoke check to expect the explicit role-specific status.
- Add CODEOWNERS and a branch-protection setup runbook.

These changes are source/PR work. They are not live on welpup.fun until the reviewed branch is merged and the protected Production workflow publishes and verifies the resulting SHA.

## Remaining account-level work

1. **Branch protection:** the audit found GitHub main unprotected. CODEOWNERS alone does not enforce review. A repository ruleset/branch-protection policy must require a pull request, one approval, code-owner review, the CI checks, stale-review dismissal, resolved review threads, no force-push and no branch deletion. The connected GitHub operations available in this session can read repository state and edit files/PRs, but cannot change repository administration settings.
2. **GitHub repository description:** the repository metadata description still describes an older market-research/Jupiter console. The README and application copy are being aligned, but repository-description editing is not available through the connected GitHub operations used here.
3. **Legacy Base44 surface:** an older Base44 WELP presentation remains independently hosted/indexed. It is not part of this GitHub repository or the linked Vercel project, so it cannot be safely edited from this repository connection. Update or retire that hosted project separately and remove conflicting fee statements.
4. **Production promotion:** do not bypass the manual Production workflow. After review and merge, publish once through the protected workflow from main, then verify the exact releaseSha, claims flags, pool feed and metadata on welpup.fun.
5. **Mainnet DAMM v2:** do not turn this flag on yet. A successful Devnet migration and position read-back are not Mainnet migration evidence. A Mainnet release needs a quote-first, simulated, wallet-signed migration, uncertain-submission recovery, verified DAMM v2 pool, both position NFTs, escrow ownership, exact LP amounts and lock/unlock conditions before the UI may call liquidity permanently locked.

## What this audit does not claim

- It does not claim that Mainnet DAMM v2 migration is enabled or safe to submit.
- It does not claim that general WELP partner fee claims are open.
- It does not claim that code on GitHub is already running on Production.
- It does not claim an independent security audit or a physical-device compatibility certification.
