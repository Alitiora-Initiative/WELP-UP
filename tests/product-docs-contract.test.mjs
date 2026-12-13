import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('manual Jupiter swap documentation does not reintroduce a WELP buy-size ceiling', () => {
  const limits = read('LIMITS.md');
  const safety = read('components/SafetyPage.tsx');
  const readme = read('README.md');
  assert.match(limits, /no WELP per-buy upper/i);
  assert.doesNotMatch(limits, /0\.02\s*SOL|maximum buy.*SOL/i);
  assert.match(safety, /No WELP max/);
  assert.doesNotMatch(safety, /0\.02\s*SOL|web buy limit is/i);
  assert.match(readme, /No WELP per-buy upper amount/);
  assert.doesNotMatch(readme, /0\.02\s*SOL/);
});

test('launchpad documentation distinguishes actual RPC features from disabled transactions', () => {
  const readme = read('README.md');
  const limits = read('LIMITS.md');
  const integration = read('docs/METEORA_DBC_INTEGRATION.md');
  assert.match(readme, /directly from Solana RPC/i);
  assert.match(readme, /Metadata.*PINATA_JWT/i);
  assert.match(readme, /Pool creation.*not enabled|does `not` yet create a DBC pool/i);
  assert.match(limits, /Claims remain disabled|claim transactions/i);
  assert.match(integration, /DBC transaction creation, swaps, fee claims and DAMM v2 migration submission remain disabled/i);
  assert.match(readme, /A DBC.*migrated.*does not prove/i);
  assert.match(readme, /existing secret names/i);
});

test('retired standalone Python runner and its controls are removed', () => {
  for (const path of ['welp', 'requirements.txt', 'tests/test_core.py', 'tests/test_limits.py', 'scripts/backup.sh', 'docs/RUNBOOK.md']) {
    assert.equal(existsSync(new URL('../' + path, import.meta.url)), false, path + ' must remain removed');
  }
  const env = read('.env.example');
  assert.doesNotMatch(env, /WELP_MAX_TRADE_SOL|WELP_MIN_TRADE_SOL|WELP_MAX_POSITIONS|WELP_LOOP_SECONDS|WELP_DATA_DIR/);
});

test('market scoring v2 publishes a 0-100 quality score with separate Watch and Blocked states', () => {
  const scorer = read('lib/market-scoring.ts');
  const api = read('app/api/markets/route.ts');
  const markets = read('components/MarketBoard.tsx');
  const signals = read('components/SignalsBoard.tsx');
  const safety = read('components/SafetyPage.tsx');
  const docs = [read('README.md'), read('LIMITS.md'), read('ROADMAP.md'), read('WHITEPAPER.md'), read('docs/ARCHITECTURE.md')].join('\n');
  assert.match(scorer, /id: 'welp-market-quality-v2'/);
  assert.match(scorer, /scoreMin: 0/);
  assert.match(scorer, /scoreMax: 100/);
  assert.match(scorer, /entryFloor: 80/);
  assert.match(scorer, /totalTrades > 0 \? buyPressure : 0/);
  assert.match(api, /scoringModel:/);
  assert.match(api, /state === 'Watch'/);
  assert.match(markets, /'Watch'/);
  assert.match(signals, /'Watch'/);
  assert.match(safety, /0–100/);
  assert.doesNotMatch(docs, /80–98|80-98/);
});
