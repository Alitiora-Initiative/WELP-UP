import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Mainnet DBC buy and sell cost quotes classify the closed wrapped-SOL ATA correctly', () => {
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const helperStart = transactions.indexOf('function mainnetTradeAccountHints(');
  const helperEnd = transactions.indexOf('/**\n * Prepare a quote-first Mainnet DBC buy.', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'Mainnet trade rent-hint helper must exist before the buy preparation path');

  const helper = transactions.slice(helperStart, helperEnd);
  assert.match(helper, /getAssociatedTokenAddressSync\(\s*NATIVE_MINT,\s*payer,\s*false,\s*TOKEN_PROGRAM_ID/s);
  assert.match(helper, /label: 'Temporary wrapped-SOL account'/);
  assert.match(helper, /temporaryRentSpaceBytes: ACCOUNT_SIZE/);
  assert.match(helper, /expectClosed: true/);
  assert.match(helper, /label: 'WELP token account'/);

  const buyStart = transactions.indexOf('export async function prepareWelpMainnetBuy(');
  const buyEnd = transactions.indexOf('/**\n * Submit only a previously prepared quote', buyStart);
  assert.ok(buyStart >= 0 && buyEnd > buyStart);
  assert.match(transactions.slice(buyStart, buyEnd), /accountHints: mainnetTradeAccountHints\(payer, baseMint\)/);

  const sellStart = transactions.indexOf('export async function prepareWelpMainnetSell(');
  const sellEnd = transactions.indexOf('/**\n * Submit only a previously prepared sell quote', sellStart);
  assert.ok(sellStart >= 0 && sellEnd > sellStart);
  assert.match(transactions.slice(sellStart, sellEnd), /accountHints: mainnetTradeAccountHints\(payer, baseMint\)/);
});
