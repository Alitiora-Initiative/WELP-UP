import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the homepage renders the Meteora DBC discovery terminal', () => {
  const page = read('app/page.tsx');
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const readme = read('README.md');
  assert.match(page, /LaunchpadDiscoveryTerminal/);
  assert.match(discovery, /Meteora DBC|DBC/);
  assert.match(discovery, /View token details/);
  assert.doesNotMatch(discovery, /QUICK_BUY_PRESETS|wl-quickbuy|buySize|MarketAnalyst|AutonomousPage|Webacy/);
  assert.match(readme, /Solana Meteora DBC Launchpad/);
  assert.doesNotMatch(readme, /Jupiter Swap API|AI analyst|market screener|vault custody/i);
});

test('the homepage no longer imports the previous market dashboard', () => {
  assert.doesNotMatch(read('app/page.tsx'), /TerminalHome|Dashboard|MarketBoard|SignalsBoard/);
});
