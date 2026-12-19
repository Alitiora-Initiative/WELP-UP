import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLaunchpadDirectory, sortLaunchpadDirectory } from '../lib/launchpad-directory.ts';

const pools = [
  { baseMint: 'MintOld', creator: 'CreatorA', poolAddress: 'PoolA', tokenName: 'Old Coin', tokenSymbol: 'OLD', migrated: false, hasSwap: true, progressBps: 7200, activationPoint: '12', fdvUsd: '1000' },
  { baseMint: 'MintNew', creator: 'CreatorB', poolAddress: 'PoolB', tokenName: 'New Coin', tokenSymbol: 'NEW', migrated: false, hasSwap: false, progressBps: 9500, activationPoint: '200', fdvUsd: '3000' },
  { baseMint: 'MintDone', creator: 'CreatorC', poolAddress: 'PoolC', tokenName: 'Done Coin', tokenSymbol: 'DONE', migrated: true, hasSwap: true, progressBps: 10000, activationPoint: '100', fdvUsd: '2000' },
];

test('directory search matches name, ticker and mint address', () => {
  assert.equal(filterLaunchpadDirectory(pools, 'old coin', 'all')[0].baseMint, 'MintOld');
  assert.equal(filterLaunchpadDirectory(pools, 'NEW', 'all')[0].baseMint, 'MintNew');
  assert.equal(filterLaunchpadDirectory(pools, 'MintDone', 'all')[0].baseMint, 'MintDone');
});

test('directory filters distinguish active curves, near graduation and migrated pools', () => {
  assert.deepEqual(filterLaunchpadDirectory(pools, '', 'live').map((pool) => pool.baseMint), ['MintOld', 'MintNew']);
  assert.deepEqual(filterLaunchpadDirectory(pools, '', 'near-graduation').map((pool) => pool.baseMint), ['MintOld', 'MintNew']);
  assert.deepEqual(filterLaunchpadDirectory(pools, '', 'graduated').map((pool) => pool.baseMint), ['MintDone']);
  assert.deepEqual(filterLaunchpadDirectory(pools, '', 'has-swaps').map((pool) => pool.baseMint), ['MintOld', 'MintDone']);
});

test('newest sort compares activation slots as bigint, not lexicographic strings', () => {
  assert.deepEqual(sortLaunchpadDirectory(pools, 'newest').map((pool) => pool.baseMint), ['MintNew', 'MintDone', 'MintOld']);
});

test('market-cap and graduation sorts use the actual FDV and curve progress fields', () => {
  assert.deepEqual(sortLaunchpadDirectory(pools, 'market-cap').map((pool) => pool.baseMint), ['MintNew', 'MintDone', 'MintOld']);
  assert.deepEqual(sortLaunchpadDirectory(pools, 'graduation').map((pool) => pool.baseMint), ['MintDone', 'MintNew', 'MintOld']);
});
