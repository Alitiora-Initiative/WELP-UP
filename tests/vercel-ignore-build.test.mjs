import test from 'node:test';
import assert from 'node:assert/strict';
import { isNonWebPath, shouldIgnoreBuild } from '../scripts/vercel-ignore-build.mjs';

test('documentation, tests and CI-only changes do not trigger a web deployment', () => {
  const changed = [
    'README.md',
    'docs/PRODUCTION_READINESS.md',
    '.github/workflows/ci.yml',
    'tests/launchpad-contract.test.mjs',
  ];
  assert.equal(shouldIgnoreBuild(changed), true);
});

test('launchpad application, data and public asset changes trigger a web deployment', () => {
  for (const path of [
    'app/coins/page.tsx',
    'components/TerminalShell.tsx',
    'components/LaunchpadDiscoveryTerminal.tsx',
    'lib/meteora-dbc.ts',
    'public/welp-up-logo.svg',
  ]) assert.equal(isNonWebPath(path), false, path);
  assert.equal(shouldIgnoreBuild(['README.md', 'app/page.tsx']), false);
});

test('package, lockfile and deployment configuration changes trigger a web deployment', () => {
  for (const path of ['package.json', 'package-lock.json', 'next.config.ts', 'tsconfig.json', 'vercel.json', '.gitignore']) {
    assert.equal(isNonWebPath(path), false, path);
  }
  assert.equal(shouldIgnoreBuild(['package-lock.json']), false);
});

test('unknown paths default to deploying rather than being ignored', () => {
  assert.equal(shouldIgnoreBuild(['new-runtime-config.json']), false);
});

test('an empty diff does not suppress the web build', () => {
  assert.equal(shouldIgnoreBuild([]), false);
});
