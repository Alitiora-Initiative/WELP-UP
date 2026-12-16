import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../', import.meta.url);
const shell = readFileSync(new URL('components/TerminalShell.tsx', root), 'utf8');
const adminPage = readFileSync(new URL('components/MainnetConfigApproval.tsx', root), 'utf8');

test('partner administration navigation is conditional on the exact partner wallet', () => {
  assert.match(shell, /useConnectedWallet\(mainnetClient\)/);
  assert.match(shell, /connected\?\.account\.address === PARTNER_FEE_CLAIMER/);
  assert.match(shell, /const visibleNavGroups: NavGroup\[\] = isPartnerAdmin\s*\?/);

  const publicNavigation = shell.slice(
    shell.indexOf('const navGroups'),
    shell.indexOf('function isActivePath'),
  );
  assert.doesNotMatch(publicNavigation, /href: '\/admin'/);
  assert.match(shell, /href: '\/admin'/);
});

test('admin transaction preparation stays restricted to the configured partner wallet', () => {
  assert.match(adminPage, /const walletMatches = walletAddress === PARTNER_FEE_CLAIMER/);
  assert.match(adminPage, /if \(!session \|\| !walletMatches\)/);
  assert.match(adminPage, /disabled=\{Boolean\(busy\) \|\| !walletMatches\}/);
});
