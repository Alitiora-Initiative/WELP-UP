import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldIgnoreBuild } from '../scripts/vercel-ignore-build.mjs';

test('Git-triggered Vercel Preview and Production deployments are always skipped', () => {
  assert.equal(shouldIgnoreBuild(), true);
  assert.equal(shouldIgnoreBuild(['app/page.tsx']), true);
  assert.equal(shouldIgnoreBuild(['package-lock.json']), true);
  assert.equal(shouldIgnoreBuild(['docs/PRODUCTION_READINESS.md']), true);
});

test('the release policy does not depend on Git diff availability', () => {
  // Missing SHAs, shallow clones and unknown paths cannot accidentally trigger
  // a paid/limited deployment. Manual releases are a separate operator action.
  assert.equal(shouldIgnoreBuild(null), true);
  assert.equal(shouldIgnoreBuild([]), true);
  assert.equal(shouldIgnoreBuild(['unknown-runtime-file.ts']), true);
});

test('Vercel Git automatic deployments are disabled for every branch', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.git?.deploymentEnabled, false);
});

test('manual Production release launcher requires approval and successful CI for the exact main commit', () => {
  const launcher = readFileSync(new URL('../.github/workflows/release-production.yml', import.meta.url), 'utf8');
  const protectedRelease = readFileSync(new URL('../.github/workflows/sync-vercel-production-secrets.yml', import.meta.url), 'utf8');

  assert.match(launcher, /^on:\s*\n\s+workflow_dispatch:/m);
  assert.match(launcher, /confirm_production_deploy:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean[\s\S]*?default:\s*false/);
  assert.match(launcher, /--repo "\$GITHUB_REPOSITORY"/);
  assert.match(launcher, /--commit "\$GITHUB_SHA"/);
  assert.match(launcher, /--event push/);
  assert.match(launcher, /needs:\s*verify-main-ci/);
  assert.match(launcher, /uses:\s*\.\/\.github\/workflows\/sync-vercel-production-secrets\.yml/);
  assert.match(launcher, /secrets:\s*inherit/);
  assert.doesNotMatch(launcher, /^\s{2}(push|pull_request|schedule):/m);
  assert.doesNotMatch(launcher, /VERCEL_TOKEN|PINATA_JWT|vercel deploy/);
  assert.match(protectedRelease, /workflow_call:[\s\S]*?confirm_production_deploy:[\s\S]*?required:\s*true[\s\S]*?type:\s*boolean/);
  assert.match(protectedRelease, /environment:\s*production/);
  assert.match(protectedRelease, /Check out the approved release commit[\s\S]*?ref:\s*\$\{\{\s*github\.sha\s*\}\}/);
  assert.doesNotMatch(protectedRelease, /ref:\s*main/);
  assert.match(protectedRelease, /NEXT_PUBLIC_WELP_RELEASE_SHA=\$GITHUB_SHA/);
});
