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
    ['app/docs/page.tsx', /title: 'WELP UP Documentation'/, /alternates: \\{ canonical: '\/docs' \\}/],
    ['app/whitepaper/page.tsx', /title: 'WELP UP Whitepaper'/, /alternates: \\{ canonical: '\/whitepaper' \\}/],
    ['app/pool-stages/page.tsx', /title: 'Pool stages'/, /alternates: \\{ canonical: '\/pool-stages' \\}/],
    ['app/admin/page.tsx', /title: 'Partner administration'/, /robots: \\{ index: false, follow: false \\}/],
    ['app/devnet/coins/page.tsx', /title: 'Devnet coin charts · WELP UP'/, /alternates: \\{ canonical: '\/devnet\/coins' \\}/],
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
  assert.match(layout, /Discover verified Meteora DBC pools, launch creator-owned tokens, trade eligible non-graduated WELP pools with wallet approval/);
  assert.match(layout, /openGraph:[\\s\\S]*?launch creator-owned tokens and trade eligible non-graduated WELP pools/);
  assert.match(layout, /twitter:[\\s\\S]*?launch creator-owned tokens and trade eligible non-graduated WELP pools/);
});

test('dynamic token detail routes use their own canonical URLs and are not indexed', () => {
  const token = read('app/token/[mint]/page.tsx');
  const devnetToken = read('app/devnet/token/[mint]/page.tsx');

  assert.match(token, /export async function generateMetadata/);
  assert.match(token, /canonical: `\/token\/\$\{encodeURIComponent\(mint\)\}`/);
  assert.match(token, /robots: \\{ index: false, follow: validBase58Mint \\}/);
  assert.match(token, /validBase58Mint/);

  assert.match(devnetToken, /export async function generateMetadata/);
  assert.match(devnetToken, /canonical: `\/devnet\/token\/\$\{encodeURIComponent\(mint\)\}`/);
  assert.match(devnetToken, /robots: \\{ index: false, follow: false \\}/);
});

test('public documentation and release copy reflects the current Mainnet state', () => {
  const docs = read('app/docs/page.tsx');
  const readme = read('README.md');
  const roadmap = read('ROADMAP.md');

  assert.match(docs, /Both shared partner-owned Blitz and Titan PoolConfigs are finalized/);
  assert.doesNotMatch(docs, /partner Titan pending/i);
  assert.match(docs, /creator-owned profiles are separate/);
  assert.match(docs, /some creator launch, DBC trading and creator-claim paths are already enabled/i);
  assert.doesNotMatch(readme, /accessible name in the pending UI refinement/i);
  assert.match(readme, /Trade search control has a screen-reader accessible name/);
  assert.match(roadmap, /original-creator DBC fee claims are enabled/i);
  assert.match(roadmap, /General partner fee claims.*remain separate open release gates/i);
  assert.doesNotMatch(roadmap, /Mainnet fee claims, DAMM v2 migration/i);
});

test('Trade search is discoverable to screen readers and uses a search input', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  assert.match(trade, /type="search"/);
  assert.match(trade, /aria-label="Search WELP launches by name, ticker or token mint"/);
});
