# WELP UP — Vercel deployment runbook

**Updated:** 14 December 2026.

## Project

- Vercel project: `welp-up`
- Git repository: `Alitiora-Initiative/WELP-UP`
- Framework: Next.js
- Production domain: https://welpup.fun
- Production branch: `main`

The project is linked through Vercel Git integration. Do not create a second Vercel project or competing deployment pipeline unless Git integration is deliberately retired.

## Deployment policy

1. Git integration creates Preview deployments for pull requests and non-production branches.
2. Merges to `main` are the production release path.
3. The ignored-build script skips changes confined to documentation, tests and CI workflow files.
4. Application pages, components, libraries, public assets, package/lockfile and build configuration changes trigger a web build.
5. If Git SHAs are missing or a diff cannot be read, the script fails open and builds; it never skips on uncertain input.
6. Do not add Vercel tokens to source, PR bodies or untrusted workflows. Git integration does not require a Vercel token in application code.

## Environment configuration

Set secrets as Sensitive server-only Vercel variables. Never use `NEXT_PUBLIC_` for credentials.

- `HELIUS_RPC_URL` and/or `HELIUS_API_KEY`: server-only Helius Solana RPC/DAS access for the Meteora DBC launchpad.
- `PINATA_JWT`: server-only public IPFS pinning used by the creator metadata studio.
- `DEVNET_TEST_KEYPAIR`: optional GitHub Actions secret used only by the manually dispatched Devnet lifecycle certification workflow. It is not a Vercel application variable.

The active cluster and public PoolConfig addresses are set in `src/config/launchpad.ts`. The application is currently pinned to Devnet. Do not add wallet private keys, seed phrases or partner private keys to Vercel.

## Release procedure

1. Confirm the pull request is reviewed and all required GitHub checks pass at the latest head SHA.
2. Confirm the exact PR head is the merge candidate; avoid merging stale CI results.
3. Merge to `main` using the repository's reviewed merge method.
4. Wait for Git integration's Production deployment.
5. In Vercel, check the deployment Git SHA against GitHub `main`.
6. Confirm the target is Production and the state is READY.
7. Confirm the `welpup.fun` alias points to that READY deployment.
8. Smoke-test `/`, `/coins`, `/devnet-evidence`, `/launch`, `/token/<mint>`, `/rewards`, `/portfolio`, `/system-status`, `/docs` and `/safety`.
9. Confirm `/api/pools`, `/api/pools/<mint>`, `/api/portfolio/<owner>`, `/api/upload-metadata` and `/api/status` return live data or explicit configuration errors.
10. Confirm transaction actions remain disabled unless their separate protocol and security release gates have passed.

## Failure handling

- If no deployment appears after a merge, inspect Git integration, project production branch, ignored-build output and build logs.
- If a deployment quota is exhausted, stop repeated deployment attempts and inspect Vercel usage/quota before retrying.
- If deployment fails, fix the build/test issue and produce a new reviewed commit. Do not promote a stale preview.
- If the ignored-build script cannot read the previous commit or calculate changed paths, it intentionally builds rather than skipping.
- Do not repeatedly call deployment APIs to work around a quota or failed Git integration.

## Rollback

Use Vercel's deployment history to promote the last known READY Production deployment only after verifying its Git SHA and compatibility with the current DBC configuration and API data model. Record the rolled-back commit and reason, then fix forward through GitHub and CI.
