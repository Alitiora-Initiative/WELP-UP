import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the trading desk lists only pools returned by the verified WELP directory API', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  const poolApi = read('app/api/pools/route.ts');
  assert.match(trade, /fetch\('\/api\/pools'/);
  assert.match(trade, /feed\?\.new/);
  assert.match(trade, /feed\?\.graduating/);
  assert.match(trade, /feed\?\.graduated/);
  assert.match(trade, /verifiedSelectedMint = selected\?\.baseMint \?\? ''/);
  assert.match(trade, /fetch\('\/api\/pools\/' \+ encodeURIComponent\(verifiedSelectedMint\)/);
  assert.match(trade, /Never query token details from a URL parameter alone/);
  assert.match(trade, /MiniCandleChart candles=\{selectedDetail\?\.candles \?\? \[\]\}/);
  assert.match(trade, /selectedDetail\?\.recentTrades/);
  assert.match(trade, /No parsed on-chain swaps yet/);
  assert.match(trade, /pool\.baseMint && pool\.poolAddress && pool\.configAddress/);
  assert.match(poolApi, /discoverWelpLaunchpadConfigs/);
  assert.match(poolApi, /launchTransactionsEnabled: false/);
  assert.doesNotMatch(trade, /mock|sample token|fake price|demo trade/i);
  assert.match(trade, /No verified WELP coins are currently in the directory/);
  assert.doesNotMatch(trade, /When Blitz or Titan Mainnet launches have been created and verified/);
});

test('buy and sell controls quote, simulate and submit only through the wallet-approved Mainnet DBC flow', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  assert.match(trade, /'buy' \| 'sell'/);
  assert.match(trade, />Buy<\/button>/);
  assert.match(trade, />Sell<\/button>/);
  assert.match(trade, /prepareWelpMainnetBuy/);
  assert.match(trade, /prepareWelpMainnetSell/);
  assert.match(trade, /Mainnet DBC buys and sells are live/);
  assert.match(trade, /Confirm buy in wallet/);
  assert.match(trade, /Confirm sell in wallet/);
  assert.doesNotMatch(trade, /executeWelpSwap|sendRawTransaction|signTransaction|signAndSendTransaction|\/swap\/v2/);
});

test('the trade desk differentiates DBC curve pools from graduated DAMM v2 pools', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  const detail = read('components/LaunchpadTokenWarRoom.tsx');
  assert.match(trade, /selected\.migrated \? 'DAMM v2 · separate route pending' : 'Meteora DBC · exact-input'/);
  assert.match(trade, /Graduated/);
  assert.match(detail, /\/trade\?mint=/);
  assert.match(detail, /The DAMM v2 transaction path and any Jupiter fallback must pass separate quote, simulation, signing and accounting checks/);
});

test('navigation, sitemap and portfolio expose the new route', () => {
  const shell = read('components/TerminalShell.tsx');
  const sitemap = read('app/sitemap.ts');
  const portfolio = read('components/LaunchpadPortfolio.tsx');
  assert.match(shell, /label: 'Trade', href: '\/trade'/);
  assert.match(sitemap, /'\/trade'/);
  assert.match(portfolio, /href=\{'\/trade\?mint='/);
});

test('the route can preselect only a mint provided by the server-rendered URL and verified feed', () => {
  const page = read('app/trade/page.tsx');
  const trade = read('components/LaunchpadTradeDesk.tsx');
  assert.match(page, /searchParams: Promise<{ mint\?: string }>/);
  assert.match(page, /initialMint=\{mint \?\? ''\}/);
  assert.match(trade, /useState\(initialMint\)/);
  assert.match(trade, /pools\.find\(\(pool\) => pool\.baseMint === selectedMint\)/);
  assert.doesNotMatch(trade, /setSelectedMint\(initialMint\)/);
});
