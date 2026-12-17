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
