import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('public application routes define clear titles, descriptions and canonical paths', () => {
  const checks = [
    ['app/page.tsx', /title: 'Discover verified Solana launches'/, /alternates: \{ canonical: '\/' \}/],
    ['app/coins/page.tsx', /title: 'Discover WELP coins'/, /alternates: \{ canonical: '\/coins' \}/],
    ['app/trade/page.tsx', /title: 'WELP trade terminal'/, /Mainnet DBC buys and sells use live quotes/],
    ['app/launch/page.tsx', /title: 'Launch a token'/, /review live Mainnet costs/],
    ['app/portfolio/page.tsx', /title: 'Wallet portfolio'/, /wallet’s SOL and verified WELP launchpad token holdings/],
    ['app/rewards/page.tsx', /title: 'Creator and partner fees'/, /Verified WELP pool creators can claim eligible pre-graduation DBC trading fees; partner claims remain limited to the approved admin pilot/],
    ['app/system-status/page.tsx', /title: 'System status'/, /verified Blitz and Titan configurations/],
    ['app/safety/page.tsx', /title: 'Safety and transaction boundaries'/, /release gates for swaps, claims and migration/],
    ['app/privacy/page.tsx', /title: 'Privacy policy'/, /IPFS uploads, service logs and privacy requests/],
    ['app/terms/page.tsx', /title: 'Terms of use'/, /service terms and risk disclosures/],
  ];

  for (const [path, title, description] of checks) {
    const source = read(path);
    assert.match(source, title, path + ' must define a meaningful browser title');
    assert.match(source, description, path + ' must explain its purpose accurately');
  }

  const layout = read('app/layout.tsx');
  assert.match(layout, /WELP UP! — Solana DBC Launchpad/);
  assert.match(layout, /verified Meteora Dynamic Bonding Curve pools/);
});

test('Trade search is discoverable to screen readers and uses a search input', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  assert.match(trade, /type="search"/);
  assert.match(trade, /aria-label="Search WELP launches by name, ticker or token mint"/);
});
