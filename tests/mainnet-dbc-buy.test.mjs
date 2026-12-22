import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Mainnet DBC buy and sell signing are enabled for verified non-graduated pools', () => {
  const config = read('src/config/launchpad.ts');
  const status = read('app/api/status/route.ts');
  const dbcStatus = read('app/api/meteora-dbc/status/route.ts');
  const browser = read('lib/launchpad/browser-transactions.ts');
  assert.match(config, /MAINNET_DBC_SWAPS_ENABLED = true/);
  assert.match(config, /MAINNET_DBC_BUYS_ENABLED = MAINNET_DBC_SWAPS_ENABLED/);
  assert.match(config, /MAINNET_DBC_SELLS_ENABLED = MAINNET_DBC_SWAPS_ENABLED/);
  assert.match(browser, /if \(!MAINNET_DBC_BUYS_ENABLED\)/);
  assert.match(status, /mainnetDbcBuysEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED/);
  assert.match(dbcStatus, /mainnetDbcBuysEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED/);
});

test('Mainnet DBC buy preparation uses the private WELP trade RPC and checks pool, config, mint and graduation state', () => {
  const browser = read('lib/launchpad/browser-transactions.ts');
  assert.match(browser, /prepareWelpMainnetBuy/);
  assert.match(browser, /function connectionForMainnetTrade\(\)/);
  assert.match(browser, /const connection = connectionForMainnetTrade\(\)/);
  assert.match(browser, /new URL\('\/api\/mainnet-trade\/rpc', window\.location\.origin\)/);
  assert.match(browser, /ACTIVE_CLUSTER !== 'mainnet-beta'/);
  assert.match(browser, /assertCreatorWallet\(session\)/);
  assert.match(browser, /pool\.poolState\.config\.equals\(configAddress\)/);
  assert.match(browser, /pool\.poolState\.baseMint\.equals\(baseMint\)/);
  assert.match(browser, /pool\.poolState\.isMigrated === 1/);
  assert.match(browser, /config\.feeClaimer\.equals\(new PublicKey\(PARTNER_FEE_CLAIMER\)\)/);
  assert.match(browser, /getMint\(connection, baseMint, 'confirmed', TOKEN_PROGRAM_ID\)/);
  assert.match(browser, /config\.tokenDecimal !== input\.tokenDecimals/);
});

test('Mainnet DBC buy is ExactIn, 1% slippage, simulated and minimum-output protected', () => {
  const browser = read('lib/launchpad/browser-transactions.ts');
  assert.match(browser, /swapQuote2\(\{[\s\S]*?swapMode: SwapMode\.ExactIn,[\s\S]*?slippageBps: 100/);
  assert.match(browser, /quote\.minimumAmountOut/);
  assert.match(browser, /minimumAmountOut: quote\.minimumAmountOut/);
  assert.match(browser, /preparePricedTransaction\(\{[\s\S]*?computeUnits: 800_000/);
  assert.match(browser, /submitPreparedTransaction\(session, internal\)/);
  assert.match(browser, /getParsedTransaction\(receipt\.signature/);
  assert.match(browser, /receivedRaw < BigInt\(internal\.minimumAmountOut\.toString\(\)\)/);
  assert.match(browser, /Do not retry; inspect signature/);
});

test('trade UI presents quote and simulated cost before any wallet submission', () => {
  const trade = read('components/LaunchpadTradeDesk.tsx');
  const css = read('components/launchpad-trade.css');
  assert.match(trade, /prepareWelpMainnetBuy/);
  assert.match(trade, /Minimum tokens received/);
  assert.match(trade, /Maximum slippage/);
  assert.match(trade, /Network fee/);
  assert.match(trade, /Exact transaction simulated at slot/);
  assert.match(trade, /disabled=\{buyBusy \|\| !MAINNET_DBC_BUYS_ENABLED\}/);
  assert.match(trade, /Wallet signing locked · real-device test pending/);
  assert.match(trade, /selected\.migrated/);
  assert.match(css, /\.wl-trade-buy-quote/);
});

test('Mainnet DBC sell is ExactIn, balance-checked, simulated and minimum-SOL protected', () => {
  const browser = read('lib/launchpad/browser-transactions.ts');
  const trade = read('components/LaunchpadTradeDesk.tsx');
  assert.match(browser, /prepareWelpMainnetSell/);
  assert.match(browser, /submitWelpMainnetSell/);
  assert.match(browser, /if \(!MAINNET_DBC_SELLS_ENABLED\)/);
  assert.match(browser, /swapBaseForQuote: true/);
  assert.match(browser, /getTokenAccountBalance\(associatedToken/);
  assert.match(browser, /minimumSolAmount/);
  assert.match(browser, /spentRaw < BigInt\(internal\.amountIn\.toString\(\)\)/);
  assert.match(trade, /prepareWelpMainnetSell/);
  assert.match(trade, /Confirm sell in wallet/);
  assert.match(trade, /Minimum SOL received/);
  assert.match(trade, /percentOfBalance/);
});

test('Mainnet automatic discovery includes creator configs and pool accounts through Helius cursor pagination', () => {
  const configs = read('lib/server/launchpad-config.ts');
  const pools = read('app/api/pools/route.ts');
  assert.match(configs, /getProgramAccountsV2/);
  assert.match(configs, /paginationKey/);
  assert.match(configs, /PARTNER_FEE_CLAIMER/);
  assert.match(configs, /getSdkConfigMismatches/);
  assert.match(pools, /discoverWelpLaunchpadConfigState/);
  assert.match(pools, /getProgramAccountsV2/);
  assert.match(pools, /paginationKey/);
  assert.match(pools, /complete: true/);
});
