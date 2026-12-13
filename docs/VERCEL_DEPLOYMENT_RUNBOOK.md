# WELP UP — Vercel deployment runbook

**Updated:** 13 December 2026.

## Project

- Vercel project: `welp-up`
- Project ID: `prj_CpBxKK2c7V007lpMUF5d1RjPkrkt`
- Git repository: `Alitiora-Initiative/WELP-UP`
- Framework: Next.js
- Production domain: https://welpup.fun
- Production branch: `main`

The project is already linked through Vercel Git integration. Do not create a second Vercel project or competing deployment pipeline unless Git integration is deliberately retired.

## Deployment policy

1. Git integration owns Preview and Production deployment creation.
2. Pull requests and non-production branches are Preview only.
3. Merges to `main` are the production release path.
4. The ignored-build script skips changes confined to documentation, tests, CI workflow files and Anchor/Rust program sources.
5. Next.js app/page/component, library, asset, package/lockfile, build configuration, `vercel.json` or unknown-path changes trigger a build.
6. If Git SHAs are missing or a diff cannot be read, the script fails open and builds; it never skips on uncertain input.
7. Do not add Vercel tokens to source, PR bodies or untrusted workflows. This Git integration does not require a Vercel token in application code.

## Environment configuration

Set secrets as Sensitive server-only Vercel variables. Never use `NEXT_PUBLIC_` for credentials.

- `JUPITER_API_KEY`: Jupiter API access, when required by the configured API plan.
- `WEBACY_API_KEY`: token screening and legacy creator-link screening.
- `PINATA_JWT`: public IPFS upload used by the legacy Pump metadata route.
- `WELP_REFERRAL_ACCOUNT` and `WELP_REFERRAL_FEE_BPS`: server-owned Jupiter referral configuration. The order route fails closed if it is not valid.
- `SOLANA_RPC_URL`: server RPC.
- `NEXT_PUBLIC_SOLANA_CLUSTER` and `NEXT_PUBLIC_SOLANA_RPC_URL`: browser wallet chain and browser RPC. They must match the server RPC network.
- `METEORA_DBC_CONFIG_ADDRESS`: public PoolConfig address on that same network.
- `WELP_AI_MODEL`: optional Vercel AI Gateway model override; the current handler has a default model and is read-only.

For Devnet testing, set browser cluster, browser RPC, server RPC and PoolConfig all to Devnet. Do not mix networks. Never add a wallet private key or seed phrase.

## Release procedure

1. Confirm the PR is reviewed and all required GitHub checks pass at the latest head SHA.
2. Confirm the exact PR head is the merge commit candidate; avoid merging stale CI results.
3. Merge to `main` using the repository's reviewed merge method.
4. Wait for the Git integration's Production deployment.
5. In Vercel, check the deployment Git SHA against GitHub `main`.
6. Confirm target is Production and state is READY.
7. Confirm the `welpup.fun` alias points to that READY deployment.
8. Smoke-test: `/`, `/markets`, `/signals`, `/swap`, `/launch-studio`, `/vault`, `/automation`, `/agent`, `/docs`, `/whitepaper`, `/safety`.
9. Check `/api/markets` returns sourced market data or an explicit error; check `/api/agent` remains analysis-only and reports provider errors without using stale or fabricated snapshots.
10. Check `/api/meteora-dbc/status` describes current read-only production capability. Do not accept deposits or announce Meteora transaction submission unless separately verified release gates have passed.

## Failure handling

- If no deployment appears after a merge, inspect Git integration, project production branch, ignored-build output and build logs.
- If a daily deployment quota is exhausted, stop repeated deployment attempts and inspect Vercel usage/quota before retrying.
- If deployment fails, fix the build/test issue and produce a new reviewed commit. Do not promote a stale preview.
- If the ignored-build script cannot read the previous commit or calculate the changed paths, it intentionally builds rather than skipping.
- Do not repeatedly call Vercel deploy APIs to work around a quota or failed Git integration.

## Rollback

Use Vercel's deployment history to promote the last known READY Production deployment only after verifying its Git SHA and its data/API compatibility. Record the rolled-back commit and reason; then fix forward through GitHub and CI.
