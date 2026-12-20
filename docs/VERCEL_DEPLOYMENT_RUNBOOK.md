# WELP UP — Vercel deployment runbook

**Updated:** 17 December 2026.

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
9. Smoke-test `/`, `/trade`, `/coins`, `/devnet-evidence`, `/launch`, `/token/<mint>`, `/rewards`, `/portfolio`, `/system-status`, `/docs` and `/safety`.
10. Confirm API routes return sourced live data or honest unavailable/configuration states.
11. Treat each transaction path independently: maintain creator launches, verified-pool DBC buys/sells and eligible original-creator DBC claims only within their existing Mainnet gates; keep general WELP partner claims restricted to the exact single-pool pilot; verify the DAMM v2 destination, Meteora keeper eligibility, WELP manual migration switch and LP-position claims separately. Keep WELP manual migration submission and DAMM v2 position-fee claims disabled until their implementation and on-chain evidence gates pass; graduated-pool swaps remain a separate venue integration.
12. Record the new deployment ID/SHA and the previous known-good rollback target.

## Failure handling

- If the protected workflow is not available or quota blocks the run, stop. Continue source, test and documentation work without bypassing the workflow or retrying Vercel.
- If a manual deployment fails, inspect its build/runtime logs and fix forward through GitHub and CI.
- Do not promote an old preview or a preview built without Production secrets.
- Preserve the previous Production deployment as rollback target. Verify compatibility with current DBC configuration and API model before rollback.

## Rollback

Rollback is also a deliberate manual operator action. Verify the old deployment's SHA, environment compatibility and current PoolConfig data model before promoting it. Record the reason and fix forward through a reviewed GitHub commit.
