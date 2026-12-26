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
    ['app/docs/page.tsx', /title: 'WELP UP Documentation'/, /Documentation for WELP creator launches, verified-pool Mainnet DBC trading, fee boundaries and the Meteora DBC launchpad/],
    ['app/whitepaper/page.tsx', /title: 'WELP UP Whitepaper'/, /Technical design, creator-owned launches, verified-pool Mainnet DBC trading/],
    ['app/pool-stages/page.tsx', /title: 'Pool stages'/, /Explore verified WELP Solana DBC pools by discovery, graduation progress and separately verified DAMM v2 migration stage/],
    ['app/admin/page.tsx', /title: 'Partner administration'/, /Read-only receipts and live verification for WELP’s finalized Mainnet Blitz and Titan partner PoolConfigs/],
    ['app/devnet/coins/page.tsx', /title: 'Devnet coin charts · WELP UP'/, /Live on-chain market data for certified WELP Solana Devnet test coins/],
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

  const canonicalChecks = [
    ['app/page.tsx', /alternates: \{ canonical: '\/' \}/],
    ['app/coins/page.tsx', /alternates: \{ canonical: '\/coins' \}/],
    ['app/docs/page.tsx', /alternates: \{ canonical: '\/docs' \}/],
    ['app/whitepaper/page.tsx', /alternates: \{ canonical: '\/whitepaper' \}/],
    ['app/pool-stages/page.tsx', /alternates: \{ canonical: '\/pool-stages' \}/],
    ['app/admin/page.tsx', /alternates: \{ canonical: '\/admin' \}/],
    ['app/devnet/coins/page.tsx', /alternates: \{ canonical: '\/devnet\/coins' \}/],
  ];
  for (const [path, canonical] of canonicalChecks) {
    assert.match(read(path), canonical, path + ' must define its own canonical URL');
  }

  assert.match(read('app/admin/page.tsx'), /robots: \{ index: false, follow: false \}/);
  assert.match(read('app/devnet/coins/page.tsx'), /robots: \{ index: false, follow: false \}/);

  const layout = read('app/layout.tsx');
  assert.match(layout, /WELP UP! — Solana DBC Launchpad/);
  assert.match(layout, /Discover verified Meteora DBC pools, launch creator-owned tokens, trade eligible non-graduated WELP pools with wallet approval/);
  assert.match(layout, /openGraph:[\s\S]*?launch creator-owned tokens and trade eligible non-graduated WELP pools/);
  assert.match(layout, /twitter:[\s\S]*?launch creator-owned tokens and trade eligible non-graduated WELP pools/);
});


test('social preview metadata uses each route URL and page-specific copy', () => {
  const helper = read('lib/site-metadata.ts');
  assert.match(helper, /new URL\\(path, SITE_URL\\)\\.toString\\(\\)/);
  assert.match(helper, /openGraph:[\\s\\S]*?url,/);
  assert.match(helper, /twitter:[\\s\\S]*?card: 'summary_large_image'/);
  assert.match(helper, /siteName: SITE_NAME/);
  assert.match(helper, /description,/);

  const routeChecks = [
    ['app/page.tsx', /path: '\\/'/],
    ['app/coins/page.tsx', /path: '\\/coins'/],
    ['app/trade/page.tsx', /path: '\\/trade'/],
    ['app/launch/page.tsx', /path: '\\/launch'/],
    ['app/liquidity/page.tsx', /path: '\\/liquidity'/],
    ['app/pool-stages/page.tsx', /path: '\\/pool-stages'/],
    ['app/devnet-evidence/page.tsx', /path: '\\/devnet-evidence'/],
    ['app/system-status/page.tsx', /path: '\\/system-status'/],
    ['app/docs/page.tsx', /path: '\\/docs'/],
    ['app/whitepaper/page.tsx', /path: '\\/whitepaper'/],
    ['app/safety/page.tsx', /path: '\\/safety'/],
    ['app/terms/page.tsx', /path: '\\/terms'/],
    ['app/privacy/page.tsx', /path: '\\/privacy'/],
    ['app/portfolio/page.tsx', /path: '\\/portfolio'/],
    ['app/rewards/page.tsx', /path: '\\/rewards'/],
    ['app/admin/page.tsx', /path: '\\/admin'/],
    ['app/devnet/coins/page.tsx', /path: '\\/devnet\\/coins'/],
    ['app/token/[mint]/page.tsx', /path: `\\/token\\/\\$\\{encodeURIComponent\\(mint\\)\\}`/],
    ['app/devnet/token/[mint]/page.tsx', /path: `\\/devnet\\/token\\/\\$\\{encodeURIComponent\\(mint\\)\\}`/],
  ];

  for (const [path, routePath] of routeChecks) {
    const source = read(path);
    assert.match(source, /createWelpSocialMetadata/);
    assert.match(source, routePath, path + ' must use its own URL for social previews');
  }

  const layout = read('app/layout.tsx');
  const rootOpenGraph = layout.match(/openGraph:\\s*\\{([\\s\\S]*?)\\n  \\},/)?.[1] ?? '';
  assert.doesNotMatch(rootOpenGraph, /^\\s*url:/m, 'the shared layout must not stamp the homepage URL onto every route');
});

test('dynamic token detail routes use their own canonical URLs and are not indexed', () => {
  const token = read('app/token/[mint]/page.tsx');
  const devnetToken = read('app/devnet/token/[mint]/page.tsx');

  assert.match(token, /export async function generateMetadata/);
  assert.match(token, /canonical:.*encodeURIComponent\(mint\)/);
  assert.match(token, /robots: \{ index: false, follow: validBase58Mint \}/);
  assert.match(token, /validBase58Mint/);

  assert.match(devnetToken, /export async function generateMetadata/);
  assert.match(devnetToken, /canonical:.*encodeURIComponent\(mint\)/);
  assert.match(devnetToken, /robots: \{ index: false, follow: false \}/);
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

test('sitemap includes public routes and excludes no-index surfaces', () => {
  const sitemap = read('app/sitemap.ts');
  const robots = read('app/robots.ts');

  assert.match(sitemap, /'\/pool-stages'/);
  for (const publicRoute of [
    "''", "'/coins'", "'/trade'", "'/launch'", "'/pool-stages'",
    "'/liquidity'", "'/devnet-evidence'", "'/system-status'",
    "'/docs'", "'/whitepaper'", "'/safety'", "'/terms'", "'/privacy'",
  ]) {
    assert.ok(sitemap.includes(publicRoute), 'sitemap must include ' + publicRoute);
  }
  for (const privateOrDynamicRoute of ["'/admin'", "'/portfolio'", "'/rewards'", "'/devnet/coins'", "'/token/[mint]'", "'/devnet/token/[mint]'"]) {
    assert.ok(!sitemap.includes(privateOrDynamicRoute), 'sitemap must not include ' + privateOrDynamicRoute);
  }
  assert.match(robots, /sitemap: 'https:\/\/welpup\.fun\/sitemap\.xml'/);
  assert.match(read('app/portfolio/page.tsx'), /robots: \{ index: false, follow: false \}/);
  assert.match(read('app/rewards/page.tsx'), /robots: \{ index: false, follow: false \}/);
});

test('Trade search is discoverable to screen readers and uses a search input', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  assert.match(trade, /type="search"/);
  assert.match(trade, /aria-label="Search WELP launches by name, ticker or token mint"/);
});
