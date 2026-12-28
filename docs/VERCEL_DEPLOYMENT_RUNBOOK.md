# WELP UP — Vercel deployment runbook

**Updated:** 28 December 2026.

## Latest Production release — 28 December 2026

The protected workflow [#52259701840](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/52259701840) completed successfully for SHA `9478c4be55c9ee56755af94e4074e3c600b67df1`. Vercel deployment `dpl_Y4ZHuiwwGrEoic19zdWigtp7A22z` is READY and serves `welpup.fun`. Live `/api/status` reports the exact SHA and feature-specific claim flags. `/api/pools` returned operational, fully paginated discovery with one verified pool and no scan errors at the final check. One earlier Helius rate-limit response returned 503 and correctly failed closed before a successful retry. See [current Production verification](CURRENT_PRODUCTION_STATUS_2026-12-28.md).

## Project

- Vercel project: `welp-up`
- Git repository: `Alitiora-Initiative/WELP-UP`
- Framework: Next.js
- Production domain: https://welpup.fun
- Production branch: `main`

The existing Vercel project remains connected for historical deployment records and runtime hosting. Do not create a second project or a competing deployment pipeline.

## Deployment policy — Git deployments disabled

WELP-UP uses a **bundle first, deploy later** release policy.

1. All work is committed to a feature/release branch and reviewed in GitHub pull requests.
2. `vercel.json` sets `git.deploymentEnabled: false`, which disables automatic Git deployments for all branches. The Ignored Build Step also returns exit code 0 as a second defence if an event reaches the build stage.
3. GitHub Actions remains responsible for lint, type checking, regression tests, dependency audit, secret scanning and Next.js build validation.
4. A GitHub merge is a source-code merge only. It is not permission to deploy. GitHub Git triggers are disabled; the protected manual workflow `.github/workflows/sync-vercel-production-secrets.yml` is the only supported Production release path.
5. After review and the operator's explicit approval, dispatch that workflow from `main` with `confirm_production_deploy=true`. It syncs only the existing Helius/Pinata secrets, builds once with the pinned Vercel CLI, assigns the production alias and runs exact-SHA/API smoke checks.
6. Never trigger repeated Vercel deployments to test a daily quota. Do not bypass the protected workflow with an ad-hoc Vercel CLI or dashboard deploy; do not upgrade the plan solely to test a route.
7. If the ignore command cannot read Git metadata or the diff is empty, it still skips Git deployment. This project deliberately fails closed against accidental deployments.
8. Do not add Vercel tokens to source, PR bodies or untrusted workflows.
9. On the current Hobby team, the Vercel API rejected project-level deployment-source policy with `pro_plan_required`; do not upgrade just for this. The committed `git.deploymentEnabled: false` file policy is the available automatic-Git safeguard.

## Latest source-versus-Production audit — 26 December 2026

- **Latest application-code baseline:** PR #210 at `1990e797f6071d8802a9740a66e9a65ac165d9bc`; Main CI run [51995030023](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51995030023) passed 44/44 project checks and Secret Scanning.
- **Audit-only updates after the application-code baseline:** PR #211 refreshed readiness/security documentation, PR #212 refreshed this deployment runbook and SEO smoke checks, and PR #213 clarified the source-baseline distinction. These PRs changed documentation and regression tests, not application runtime code. The latest checked main-branch CI after PR #213, run [51996716929](https://github.com/Alitiora-Initiative/WELP-UP/actions/runs/51996716929), passed 44/44 project checks and Secret Scanning.
- **Current Production alias:** deployment `dpl_9bntfUMKzyb1cBiZYSe2swmfM1P7`, READY, serving source SHA `898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a` on `welpup.fun`. Compare the exact application-code and deployed SHA values; do not rely on a commit-count estimate when documentation-only merges also advance `main`.
- **Unpublished source fixes:** the application-code baseline corrects the public sitemap, marks connected-wallet Portfolio and Creator Fees routes no-index, gives Pool Stages/Docs/Whitepaper their own canonical URLs, and supplies route-specific Open Graph/Twitter metadata. The live domain still serves the older SEO output until the protected manual release is completed.
- **Live mismatch to clear at release:** the current live sitemap still lists `/portfolio` and omits `/pool-stages`; `/portfolio` and `/rewards` are still indexable; `/pool-stages`, `/docs` and `/whitepaper` still point their canonical and social metadata at the homepage. Do not mark these fixes released until the live HTML and sitemap checks below pass.
- **GitHub branch governance:** the GitHub `main` branch endpoint currently reports `protected: false`. The available repository connection is read-only for branch rules, so this audit did not change the setting. Configure the rules described in `docs/BRANCH_PROTECTION.md`; CODEOWNERS alone does not require reviews.

A source merge or passing CI is not a Production deployment. The exact deployed `/api/status` `releaseSha` remains the final release check.

**Verified 17 December 2026:** protected Production workflow #30 (run `50011563798`) successfully deployed source SHA `5f336e198e9aed6ff514a96e3f5b8b5d9130def7` as Vercel deployment `dpl_6BXw39EFMeRAecyxyrsfMNEnrUCD` and assigned `welpup.fun`. Its final smoke checks confirmed the exact release SHA, both immutable shared configs and the operational, fully paginated pool feed with zero scan errors. The release includes PR #133's CSS cascade, route metadata and search-accessibility fixes. Live API and served-stylesheet checks confirmed the deployed result. The protected workflow remains the supported operator-controlled release mechanism.

## Environment configuration

Set secrets as Sensitive server-only Vercel variables. Never use `NEXT_PUBLIC_` for credentials.

- `HELIUS_RPC_URL` and/or `HELIUS_API_KEY`: server-only Helius Solana RPC/DAS access for the Meteora DBC launchpad.
- `PINATA_JWT`: server-only public IPFS pinning used by the creator metadata studio.
- `DEVNET_TEST_KEYPAIR`: optional GitHub Actions secret used only by the manually dispatched Devnet lifecycle certification workflow. It is not a Vercel application variable.

The active cluster and public PoolConfig addresses are set in `src/config/launchpad.ts`. Do not add wallet private keys, seed phrases or partner private keys to Vercel.

## Manual release checklist

A deliberate deployment must not happen until all of these gates pass:

1. The relevant pull request is reviewed and all required checks pass at its exact latest head SHA.
2. The PR is merged or the exact reviewed SHA is selected as the release candidate.
3. The exact Git SHA and dependency lockfile are recorded.
4. Production Helius/Pinata variables are verified without exposing their values.
5. The user explicitly approves a manual deployment.
6. Confirm the available deployment quota before the single planned release.
7. Dispatch the protected GitHub Production workflow once from `main`; do not use a Vercel dashboard deployment, ad-hoc CLI deploy or stale Preview as a substitute.
8. Verify the Production target, READY status and `welpup.fun` alias.
9. Smoke-test `/`, `/coins`, `/trade`, `/pool-stages`, `/liquidity`, `/devnet-evidence`, `/launch`, `/token/<mint>`, `/rewards`, `/portfolio`, `/system-status`, `/docs`, `/whitepaper`, `/safety`, `/terms` and `/privacy`; every route must return its expected HTTP status and meaningful page content.
10. Verify SEO output on the live domain: `/sitemap.xml` includes `/pool-stages` and excludes no-index connected-wallet/admin and dynamic token routes; `/portfolio`, `/rewards` and `/admin` render `noindex`; each public route has its own canonical URL and route-specific Open Graph/Twitter URL, title and description. Check `/robots.txt` still points at the sitemap.
11. Confirm API routes return sourced live data or honest unavailable/configuration states.
12. Treat each transaction path independently: creator launches and verified-pool DBC buys/sells remain quote-first and wallet-approved; creator trading-fee claims are allowed only to the original creator; partner trading-fee and pool-creation-fee claims are allowed only to the configured WELP partner wallet across verified pools. Before any claim, verify a fresh complete pool/config scan, live accrued amount or on-chain creation-claim bit, exact SDK message, simulation, fee/rent/refund breakdown and destination receipt. Do not treat the source permission change as deployed until `/api/status` confirms the exact release SHA and role-specific flags. Keep WELP-managed DAMM v2 migration submission, DAMM v2 position-fee claims and graduated-pool swaps separately gated until their implementation and on-chain evidence gates pass.
13. Record the new deployment ID/SHA and the previous known-good rollback target.

## Failure handling

- If the protected workflow is not available or quota blocks the run, stop. Continue source, test and documentation work without bypassing the workflow or retrying Vercel.
- If a manual deployment fails, inspect its build/runtime logs and fix forward through GitHub and CI.
- Do not promote an old preview or a preview built without Production secrets.
- Preserve the previous Production deployment as rollback target. Verify compatibility with current DBC configuration and API model before rollback.

## Rollback

Rollback is also a deliberate manual operator action. Verify the old deployment's SHA, environment compatibility and current PoolConfig data model before promoting it. Record the reason and fix forward through a reviewed GitHub commit.
