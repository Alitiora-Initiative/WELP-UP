import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLaunchpadDirectory, sortLaunchpadDirectory } from '../lib/launchpad-directory.ts';
import { readFile } from 'node:fs/promises';

const [shellSource, shellStyles, discoveryStyles, warRoomSource, warRoomStyles] = await Promise.all([
  readFile(new URL('../components/TerminalShell.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../app/terminal.css', import.meta.url), 'utf8'),
  readFile(new URL('../components/launchpad-terminal.css', import.meta.url), 'utf8'),
  readFile(new URL('../components/LaunchpadTokenWarRoom.tsx', import.meta.url), 'utf8'),
  readFile(new URL('../components/launchpad-war-room.css', import.meta.url), 'utf8'),
]);

const pools = [
  { baseMint: 'MintOld', creator: 'CreatorA', poolAddress: 'PoolA', tokenName: 'Old Coin', tokenSymbol: 'OLD', migrated: false, progressBps: 7200, activationPoint: '12', fdvUsd: '1000' },
  { baseMint: 'MintNew', creator: 'CreatorB', poolAddress: 'PoolB', tokenName: 'New Coin', tokenSymbol: 'NEW', migrated: false, progressBps: 9500, activationPoint: '200', fdvUsd: '3000' },
  { baseMint: 'MintDone', creator: 'CreatorC', poolAddress: 'PoolC', tokenName: 'Done Coin', tokenSymbol: 'DONE', migrated: true, progressBps: 10000, activationPoint: '100', fdvUsd: '2000' },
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
});

test('newest sort compares activation slots as bigint, not lexicographic strings', () => {
  assert.deepEqual(sortLaunchpadDirectory(pools, 'newest').map((pool) => pool.baseMint), ['MintNew', 'MintDone', 'MintOld']);
});

test('market-cap and graduation sorts use the actual FDV and curve progress fields', () => {
  assert.deepEqual(sortLaunchpadDirectory(pools, 'market-cap').map((pool) => pool.baseMint), ['MintNew', 'MintDone', 'MintOld']);
  assert.deepEqual(sortLaunchpadDirectory(pools, 'graduation').map((pool) => pool.baseMint), ['MintDone', 'MintNew', 'MintOld']);
});


test('phone shell exposes five primary destinations and a live SOL price pill', () => {
  for (const label of ['Home', 'Coins', 'Launch', 'Rewards', 'Portfolio']) {
    assert.match(shellSource, new RegExp("label: '" + label + "'"));
  }
  assert.match(shellSource, /command-mobile-bottom-nav/);
  assert.match(shellSource, /fetch\('\/api\/sol-usd'/);
  assert.match(shellStyles, /@media \(max-width: 640px\)/);
  assert.match(shellStyles, /min-height: 44px/);
  assert.match(shellStyles, /font-size: 16px !important/);
});

test('token war room exposes accessible mobile Chart, Buy/Sell and Trades/Info views', () => {
  assert.match(warRoomSource, /data-mobile-view=\{mobileView\}/);
  assert.match(warRoomSource, /role="tablist"/);
  assert.match(warRoomSource, /aria-selected=\{mobileView === 'chart'\}/);
  assert.match(warRoomSource, /aria-selected=\{mobileView === 'trade'\}/);
  assert.match(warRoomSource, /aria-selected=\{mobileView === 'info'\}/);
  assert.match(warRoomStyles, /position: sticky; top: 60px/);
  assert.match(warRoomStyles, /min-height: 44px/);
  assert.match(warRoomStyles, /minmax\(0, 1fr\) 320px/);
  assert.match(warRoomStyles, /minmax\(0, 1fr\) 380px/);
});

test('discovery grids use one, two and three columns at the defined responsive breakpoints', () => {
  assert.match(discoveryStyles, /@media \(min-width: 761px\) and \(max-width: 1366px\)/);
  assert.match(discoveryStyles, /@media \(min-width: 1367px\)/);
  assert.match(discoveryStyles, /repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(discoveryStyles, /repeat\(3, minmax\(0, 1fr\)\)/);
  // CSS minification may remove spaces; test the responsive rule semantically.
  assert.match(discoveryStyles, /\\.wl-directory-results\\s*\\{\\s*grid-template-columns:\\s*minmax\\(0,\\s*1fr\\);\\s*\\}/);
});
