import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shouldIgnoreBuild } from '../scripts/vercel-ignore-build.mjs';

const APPROVED_SHA = 'd51807f2ea35f21a275476657ad623767e9a67b1';

test('Git-triggered Vercel Preview and Production deployments are skipped by default', () => {
  assert.equal(shouldIgnoreBuild({}), true);
  assert.equal(shouldIgnoreBuild({ VERCEL_ENV: 'preview' }), true);
  assert.equal(shouldIgnoreBuild({
    VERCEL_ENV: 'production',
    VERCEL_GIT_COMMIT_REF: 'main',
    VERCEL_GIT_COMMIT_SHA: APPROVED_SHA,
  }), true);
});

test('only an exact explicitly approved Production deployment of main can proceed', () => {
  assert.equal(shouldIgnoreBuild({
    WELP_MANUAL_RELEASE_COMMIT: APPROVED_SHA,
    VERCEL_ENV: 'production',
    VERCEL_GIT_COMMIT_REF: 'main',
    VERCEL_GIT_COMMIT_SHA: APPROVED_SHA,
  }), false);
});

test('the manual release bypass rejects preview, wrong branch, wrong SHA and malformed SHA', () => {
  const common = {
    WELP_MANUAL_RELEASE_COMMIT: APPROVED_SHA,
    VERCEL_GIT_COMMIT_SHA: APPROVED_SHA,
    VERCEL_GIT_COMMIT_REF: 'main',
  };
  assert.equal(shouldIgnoreBuild({ ...common, VERCEL_ENV: 'preview' }), true);
  assert.equal(shouldIgnoreBuild({ ...common, VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_REF: 'release' }), true);
  assert.equal(shouldIgnoreBuild({ ...common, VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: '0'.repeat(40) }), true);
  assert.equal(shouldIgnoreBuild({ ...common, VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: 'not-a-sha' }), true);
  assert.equal(shouldIgnoreBuild({ ...common, VERCEL_ENV: 'production', WELP_MANUAL_RELEASE_COMMIT: 'different' }), true);
});

test('Vercel Git automatic deployments remain disabled for every branch', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(config.git?.deploymentEnabled, false);
});
