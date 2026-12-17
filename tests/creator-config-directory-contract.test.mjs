import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('verified directory only lists a DBC pool created by the leftover receiver in its WELP config', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');

  assert.match(pools, /pool\.creator !== scan\.snapshot\.config\.leftoverReceiver/);
  assert.match(detail, /pool\.creator !== snapshot\.config\.leftoverReceiver/);
  assert.match(portfolio, /pool\.creator === scan\.snapshot\.config\.leftoverReceiver/);
});

test('Devnet directory discovery uses the verified Devnet tier fee claimer, not the Mainnet Trust address', () => {
  const verifier = read('lib/server/launchpad-config.ts');
  assert.match(verifier, /const discoveryFeeClaimer = ACTIVE_CLUSTER === 'devnet'/);
  assert.match(verifier, /defaults\.find\(\(snapshot\).*=> snapshot\.ok\)\?\.config\.feeClaimer/);
  assert.match(verifier, /bytes: discoveryFeeClaimer/);
  assert.match(verifier, /decoded\.feeClaimer !== discoveryFeeClaimer/);
});

test('the existing passed Devnet lifecycle archive remains test-only evidence', () => {
  const archive = read('public/launchpad/devnet-certifications.json');
  const evidence = read('components/DevnetEvidencePage.tsx');
  assert.match(archive, /"network": "devnet"/);
  assert.match(archive, /"status": "passed"/);
  assert.match(evidence, /record\.network\.toUpperCase\(\)\}\s*· TEST ONLY/);
  assert.doesNotMatch(read('src/config/launchpad.ts'), /export const ACTIVE_CLUSTER: SolanaCluster = 'devnet'/);

});

test('creator config discovery only exposes independently verified configs owned by the requested creator', () => {
  const route = read('app/api/launchpad/configs/[creator]/route.ts');
  const discovery = read('lib/server/launchpad-config.ts');
  const browser = read('lib/launchpad/browser-transactions.ts');
  const studio = read('components/LaunchpadCreateCoin.tsx');

  assert.match(route, /discoverWelpLaunchpadConfigs/);
  assert.match(route, /snapshot\.partnerFeeClaimer === PARTNER_FEE_CLAIMER/);
  assert.match(route, /snapshot\.config\.leftoverReceiver === creator/);
  assert.match(route, /Cache-Control.*no-store/);
  assert.match(discovery, /METEORA_DBC_CONFIG_FEE_CLAIMER_OFFSET/);
  assert.match(discovery, /METEORA_DBC_CONFIG_QUOTE_MINT_OFFSET/);
  const poolRoute = read('app/api/pools/route.ts');
  assert.ok(poolRoute.includes('...(paginationKey === null ? {} : { paginationKey }),'),
    'the first Helius VirtualPool page must omit a null cursor as well as PoolConfig discovery');
  assert.match(discovery, /paginationKey === null \? \{\} : \{ paginationKey \}/,
    'the initial Helius V2 page must omit a null cursor and subsequent pages must send only a real cursor');
  assert.match(discovery, /getSdkConfigMismatches\(decoded, 'blitz', entry\.pubkey\)/);
  assert.match(browser, /const existingConfig = await client\.state\.getPoolConfig\(address\)/);
  assert.match(browser, /assertConfigMatchesSelection\(existingConfig, input, creator\)/);
  assert.match(browser, /reusedExisting: true/);
  assert.match(studio, /prepareWelpLaunchConfig/);
  assert.match(studio, /existing creator-owned WELP PoolConfigs/);
});

test('verified public pool directory ties each listed pool to the verified config creator address', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');
  assert.match(pools, /pool\.creator !== scan\.snapshot\.config\.leftoverReceiver/);
  assert.match(detail, /pool\.creator !== snapshot\.config\.leftoverReceiver/);
  assert.match(portfolio, /pool\.creator === scan\.snapshot\.config\.leftoverReceiver/);
});
