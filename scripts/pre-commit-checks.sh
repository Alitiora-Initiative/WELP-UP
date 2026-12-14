#!/usr/bin/env sh
set -eu

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

fail() {
  printf '\nPRE-COMMIT BLOCKED: %s\n' "$1" >&2
  exit 1
}

command -v node >/dev/null 2>&1 || fail "Node.js 24+ is required."
command -v npm >/dev/null 2>&1 || fail "npm is required."
[ -d node_modules ] || fail "Dependencies are missing. Run npm ci first."

printf '\n== Launchpad JavaScript quality ==\n'
npm run lint
npm run typecheck
npm run test:security
npm run test:meteora-dbc
npm run test:solana-rpc-compat
npm run test:meteora-config-builder
npm run test:launchpad-economics
npm run test:launchpad-metadata
npm run test:launchpad-contract
npm run test:launchpad-directory
npm run test:sol-usd
npm run test:meteora-wallet
npm run test:homepage-contract
npm run test:product-contract
npm run test:vercel-deploy-gate
npm run test:git-hooks
npm run build

printf '\nPRE-COMMIT PASSED: all launchpad checks completed.\n'
