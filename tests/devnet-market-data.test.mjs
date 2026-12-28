import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Devnet market RPC is pinned to Devnet and blocks transaction submission', () => {
  const rpc = read('lib/server/devnet-rpc.ts');
  assert.match(rpc, /getRpcUrl\('devnet'\)/);
  assert.match(rpc, /devnet\.helius-rpc\.com/);
  assert.match(rpc, /api\.devnet\.solana\.com/);
  assert.match(rpc, /method\.startsWith\('get'\)/);
  assert.match(rpc, /read-only RPC methods only/);
  assert.doesNotMatch(rpc, /sendTransaction|sendRawTransaction|requestAirdrop/);
});

test('Devnet directory only publishes pools matching exact certified Devnet records', () => {
  const indexer = read('lib/server/devnet-pools.ts');
  assert.match(indexer, /DEVNET_DBC_CONFIG/);
  assert.match(indexer, /DEVNET_TITAN_DBC_CONFIG/);
  assert.match(indexer, /getDevnetCertifiedTokenMetadata\('devnet'/);
  assert.match(indexer, /if \(!metadata\) continue/);
  assert.match(indexer, /getProgramAccounts/);
  assert.match(indexer, /METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET/);
  assert.doesNotMatch(indexer, /ACTIVE_CLUSTER/);
  assert.doesNotMatch(indexer, /mainnet\.helius-rpc\.com/);
});

test('Devnet market API is separate from Mainnet pool routes and returns a Devnet identity', () => {
  const directory = read('app/api/devnet/pools/route.ts');
  const detail = read('app/api/devnet/pools/[mint]/route.ts');
  assert.match(directory, /getDevnetCoinDirectory/);
  assert.match(directory, /network: 'devnet'/);
  assert.match(detail, /getDevnetCoinDetail/);
  assert.match(detail, /decodeBase58/);
  assert.match(detail, /network: 'devnet'/);
  assert.doesNotMatch(directory + detail, /@\/app\/api\/pools/);
});

test('Devnet pages use only Devnet APIs and explicitly disclose migrated DBC chart limits', () => {
  const directory = read('components/DevnetCoinDirectory.tsx');
  const chart = read('components/DevnetTokenChart.tsx');
  const shell = read('components/TerminalShell.tsx');
  const evidence = read('components/DevnetEvidencePage.tsx');
  assert.match(directory, /\/api\/devnet\/pools/);
  assert.match(directory, /SOLANA DEVNET · TEST NETWORK ONLY/);
  assert.match(chart, /\/api\/devnet\/pools\//);
  assert.match(chart, /\?cluster=devnet/);
  assert.match(chart, /post-graduation DAMM v2 trading history is not included/);
  assert.match(chart, /WELP will not draw sample candles/);
  assert.match(shell, /isDevnetMarketPage/);
  assert.match(shell, /DEVNET · READ ONLY/);
  assert.match(shell, /WalletConnectionControl/);
  assert.match(evidence, /href="\/devnet\/coins"/);
});


test('Devnet RPC uses a bounded Devnet-only fallback and coalesces expensive duplicate reads', () => {
  const rpc = read('lib/server/devnet-rpc.ts');
  assert.match(rpc, /function devnetEndpoints/);
  assert.match(rpc, /https:\/\/api\.devnet\.solana\.com/);
  assert.match(rpc, /isTransientRpcError/);
  assert.match(rpc, /-32603, -32000, -32005/);
  assert.match(rpc, /const inFlight = new Map/);
  assert.match(rpc, /SUCCESS_CACHE_TTL_MS/);
  assert.match(rpc, /did not substitute Mainnet data/);
  assert.doesNotMatch(rpc, /mainnet\.helius-rpc\.com|api\.mainnet-beta\.solana\.com/);
});

test('Devnet directory RPC outages are HTTP 503 and are never cached as empty coin lists', () => {
  const route = read('app/api/devnet/pools/route.ts');
  assert.match(route, /directory\.state === 'rpc_unavailable'/);
  assert.match(route, /status: 503/);
  assert.match(route, /'Cache-Control': 'no-store'/);
  assert.match(route, /stale-if-error=120/);
});

test('Devnet chart history is bounded and incomplete RPC history is not presented as a complete empty chart', () => {
  const indexer = read('lib/server/devnet-pools.ts');
  const detail = read('app/api/devnet/pools/[mint]/route.ts');
  const directoryUi = read('components/DevnetCoinDirectory.tsx');
  const chartUi = read('components/DevnetTokenChart.tsx');
  assert.match(indexer, /limit: 40/);
  assert.match(indexer, /start \+= 2/);
  assert.match(indexer, /historyReadFailures/);
  assert.match(indexer, /did not generate candles from failed RPC reads/);
  assert.match(indexer, /directoryComplete: directory\.state === 'operational'/);
  assert.match(indexer, /historyComplete: historyReadFailures === 0/);
  assert.match(detail, /stale-if-error=120/);
  assert.match(directoryUi, /Certified coin count unavailable/);
  assert.match(directoryUi, /No coin count or chart has been inferred from this failed read/);
  assert.match(chartUi, /These candles use only transactions successfully read from Devnet/);
});
