import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('external market endpoint verifies WELP pool membership before calling aggregators', () => {
  const route = read('app/api/market/[mint]/route.ts');
  assert.match(route, /getVerifiedPoolDetail/);
  assert.match(route, /safeText\(pool\?\.baseMint, 64\) !== mint/);
  assert.match(route, /api\.jup\.ag\/price\/v3/);
  assert.match(route, /api\.dexscreener\.com\/token-pairs\/v1\/solana/);
  assert.match(route, /api\.geckoterminal\.com\/api\/v2\/networks\/solana\/tokens/);
  assert.match(route, /Cache-Control.*s-maxage=60/);
  assert.doesNotMatch(route, /sendRawTransaction|sendTransaction|signAndSendTransaction|Keypair\.generate|secretKey/);
});

test('the external market endpoint separates providers and does not substitute external prices for chain state', () => {
  const route = read('app/api/market/[mint]/route.ts');
  const ui = read('components/LaunchpadTokenWarRoom.tsx');
  assert.match(route, /methodology/);
  assert.match(route, /highest-liquidity/i);
  assert.match(route, /highest-reserve/i);
  assert.match(route, /Last qualifying trade price/);
  assert.match(ui, /EXTERNAL MARKET CONTEXT/);
  assert.match(ui, /WELP DBC chart above remains on-chain/);
  assert.match(read('docs/MARKET_DATA_AGGREGATION.md'), /Stryke/);
});

test('provider market data is displayed as secondary context with an explicit pool/source label', () => {
  const ui = read('components/LaunchpadTokenWarRoom.tsx');
  assert.match(ui, /Jupiter Price API v3/);
  assert.match(ui, /DEX Screener/);
  assert.match(ui, /GeckoTerminal/);
  assert.match(ui, /external pool OHLCV/);
  assert.match(ui, /not WELP DBC trade history/i);
});

test('token detail exposes the actual first-buy wallet receipt for the matching mint', () => {
  const ui = read('components/LaunchpadTokenWarRoom.tsx');
  const readme = read('README.md');
  assert.match(ui, /133\.996229/);
  assert.match(ui, /FhVo3mq\.\.\.2hmHLuM/);
  assert.match(ui, /VERIFIED_FIRST_BUY_RECEIPT/);
  assert.match(readme, /133\.996229 WLP/);
});

test('market price formatter and receipt section are present in token details', () => {
  const ui = read('components/LaunchpadTokenWarRoom.tsx');
  assert.match(ui, /toLocaleString\('en-US'/);
  assert.match(ui, /const pool = detail\?\.pool/);
  assert.match(ui, /const security = detail\?\.security/);
  assert.match(ui, /wl-first-buy-receipt/);
});
