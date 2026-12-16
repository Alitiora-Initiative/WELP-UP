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
