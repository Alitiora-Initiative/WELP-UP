# Protecting the WELP-UP default branch

**Required target:** main

The repository was observed with branch protection disabled on 20 December 2026. The .github/CODEOWNERS file only identifies a requested reviewer; it does not enforce a review by itself.

Configure a GitHub repository ruleset or branch-protection rule for main with:

1. Require a pull request before merging.
2. Require at least one approving review.
3. Require review from Code Owners.
4. Dismiss stale approvals when new commits are pushed.
5. Require conversation resolution.
6. Require the GitHub Actions CI checks: **Secret Scanning** and **Meteora DBC launchpad checks**.
7. Block force pushes and branch deletion.
8. Apply the policy to administrators as well.

Do not require a Production deployment check for ordinary pull requests: Production deployments are manual-only and must not run on each commit. Production is released separately through .github/workflows/sync-vercel-production-secrets.yml, with its explicit confirmation input and post-deployment release-SHA/API checks.

## Verification

After saving the rule, verify that GitHub shows main as protected, both CI checks are required, and an unreviewed pull request cannot merge. A CODEOWNERS entry is not proof of protection.
