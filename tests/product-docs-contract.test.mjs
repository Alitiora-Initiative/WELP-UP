import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL('../' + path, import.meta.url));

test('public product docs describe the Meteora DBC launchpad and its release boundaries', () => {
  const readme = read('README.md');
  const roadmap = read('ROADMAP.md');
  const limits = read('LIMITS.md');
  const integration = read('docs/METEORA_DBC_INTEGRATION.md');
  assert.match(readme, /Meteora Dynamic Bonding Curve/i);
  assert.match(readme, /Solana RPC/i);
  assert.match(readme, /PINATA_JWT/);
  assert.match(readme, /createPoolWithFirstBuy/);
  assert.match(readme, /A DBC migrated flag alone never means.*locked/i);
  assert.match(roadmap, /Remaining live certification/);
  assert.match(limits, /Curve swaps/);
  assert.match(integration, /quote-reserve graduation threshold/);
  assert.match(integration, /DAMM v2 Position accounts/);
});

test('launchpad routes and runtime use only existing Helius and Pinata secret names', () => {
  const config = read('src/config/launchpad.ts');
  const rpc = read('lib/server/launchpad-rpc.ts');
  const metadata = read('lib/server/launchpad-metadata.ts');
  const cli = read('scripts/lib/helius-rpc.ts');
  assert.match(config, /DEVNET_DBC_CONFIG = ''/);
  assert.match(config, /MAINNET_DBC_CONFIG = ''/);
  assert.match(config, /DBC_CONFIG_ADDRESS = getActiveDbcConfig\(\)/);
  assert.match(config, /: 'devnet'/);
  // The RPC module delegates endpoint selection to the shared cluster config.
  assert.match(rpc, /getRpcUrl/);
  assert.match(config, /HELIUS_RPC_URL/);
  assert.match(config, /HELIUS_API_KEY/);
  assert.match(metadata, /PINATA_JWT/);
  assert.match(cli, /getRpcUrl\(\)/);
  assert.doesNotMatch(rpc + metadata + cli, /process\.env\.(?:DBC_CONFIG_ADDRESS|PARTNER_FEE_CLAIMER|PARTNER_PRIVATE_KEY|DATABASE_URL)/);
});

test('legacy WELP custom launch and PumpPortal creation route is not exposed in the app', () => {
  for (const path of [
    'components/LaunchStudioCreatorStudio.tsx',
    'components/MeteoraDcbLaunchpad.tsx',
    'lib/launch-program.ts',
    'lib/launchpad-config.ts',
    'lib/server/meteora-dbc.ts',
    'lib/server/pump-metadata.ts',
    'app/api/launch/prepare/route.ts',
    'app/api/launch/submit/route.ts',
    'app/api/launch/metadata/route.ts',
    'app/api/program-status/route.ts',
    'docs/PUMPFUN_METADATA_SETUP.md',
  ]) {
    assert.equal(exists(path), false, path + ' must remain removed');
  }
  assert.match(read('app/launch-studio/page.tsx'), /redirect\('\/launch'\)/);
  const nav = read('components/TerminalShell.tsx');
  assert.match(nav, /href: '\/launch'/);
  assert.doesNotMatch(nav, /PumpPortal|Legacy launch studio|Swap desk|href: '\/swap'|href: '\/launch-studio'/);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.scripts['test:pump-metadata'], undefined);
  assert.equal(pkg.scripts['test:launchpad-config'], undefined);
});

test('retired standalone Python runner and its controls are absent', () => {
  for (const path of ['welp', 'requirements.txt', 'tests/test_core.py', 'tests/test_limits.py', 'scripts/backup.sh', 'docs/RUNBOOK.md']) {
    assert.equal(exists(path), false, path + ' must remain removed');
  }
  const env = read('.env.example');
  assert.doesNotMatch(env, /WELP_MAX_TRADE_SOL|WELP_MIN_TRADE_SOL|WELP_MAX_POSITIONS|WELP_LOOP_SECONDS|WELP_DATA_DIR/);
});

test('market scoring v2 contract remains covered independently of the launchpad', () => {
  const scorer = read('lib/market-scoring.ts');
  const api = read('app/api/markets/route.ts');
  const markets = read('components/MarketBoard.tsx');
  const signals = read('components/SignalsBoard.tsx');
  const safety = read('components/SafetyPage.tsx');
  assert.match(scorer, /id: 'welp-market-quality-v2'/);
  assert.match(scorer, /scoreMin: 0/);
  assert.match(scorer, /scoreMax: 100/);
  assert.match(scorer, /entryFloor: 80/);
  assert.match(scorer, /totalTrades > 0 \? buyPressure : 0/);
  assert.match(api, /scoringModel:/);
  assert.match(api, /state === 'Watch'/);
  assert.match(markets, /'Watch'/);
  assert.match(signals, /'Watch'/);
  assert.match(safety, /WELP reads public Solana state/);
  assert.match(safety, /Build → simulate → review → sign → confirm/);
});
