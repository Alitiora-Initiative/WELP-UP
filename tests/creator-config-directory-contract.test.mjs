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

  assert.match(route, /discoverWelpLaunchpadConfigState/);
  assert.match(route, /if \(!discovery\.discoveryComplete\)/);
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
  assert.match(discovery, /getSdkConfigMismatches\(candidate, 'blitz', entry\.pubkey\)/);
  assert.match(browser, /const existingConfig = await client\.state\.getPoolConfig\(address\)/);
  assert.match(browser, /assertConfigMatchesSelection\(existingConfig, input, creator\)/);
  assert.match(browser, /reusedExisting: true/);
  assert.match(studio, /prepareWelpLaunchConfig/);
  assert.match(studio, /existing creator-owned WELP PoolConfigs/);
});

test('PoolConfig discovery distinguishes rejected candidates from an incomplete RPC scan and exposes admin diagnostics', () => {
  const discovery = read('lib/server/launchpad-config.ts');
  const pools = read('app/api/pools/route.ts');
  const status = read('app/api/status/route.ts');
  assert.match(discovery, /discoveryComplete: boolean/);
  assert.match(discovery, /CANDIDATE_DISCOVERY_TTL_MS = 15_000/);
  assert.match(discovery, /getAccountInfo/);
  assert.match(discovery, /discoveryComplete = false/);
  assert.match(discovery, /rejected PoolConfig candidate/);
  assert.match(pools, /if \(!discovery\.discoveryComplete\)/);
  assert.match(status, /rejectedPoolConfigCandidates: discovery\.rejectedCandidates/);
  for (const path of [
    'app/api/pools/[mint]/route.ts',
    'app/api/portfolio/[owner]/route.ts',
    'app/api/launchpad/configs/[creator]/route.ts',
    'app/api/meteora-dbc/status/route.ts',
    'app/api/mainnet-trade/rpc/route.ts',
  ]) {
    const caller = read(path);
    assert.match(caller, /discoverWelpLaunchpadConfigState/);
    assert.match(caller, /discoveryComplete/);
  }
  assert.match(discovery, /if \(snapshot\.ok\) dynamic\.push\(snapshot\)/,
    'a valid candidate is included only after full independent snapshot validation');
  assert.match(discovery, /else \{\s*console\.warn\('\[launchpad-config\] rejected PoolConfig candidate'/,
    'a hostile candidate is logged and excluded without marking discovery incomplete');
});

test('verified public pool directory ties each listed pool to the verified config creator address', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');
  assert.match(pools, /pool\.creator !== scan\.snapshot\.config\.leftoverReceiver/);
  assert.match(detail, /pool\.creator !== snapshot\.config\.leftoverReceiver/);
  assert.match(portfolio, /pool\.creator === scan\.snapshot\.config\.leftoverReceiver/);
});
