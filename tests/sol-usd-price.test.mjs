import assert from 'node:assert/strict';
import test from 'node:test';
import { selectSolUsdFromPairs, WSOL_MINT } from '../lib/sol-usd-price.ts';

const stableMint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

test('SOL/USD is selected from a WSOL base-token pool by deepest liquidity', () => {
  const result = selectSolUsdFromPairs([
    {
      chainId: 'solana',
      baseToken: { address: WSOL_MINT },
      quoteToken: { address: stableMint },
      priceUsd: '145.2',
      priceNative: '1',
      liquidity: { usd: 20_000 },
    },
    {
      chainId: 'solana',
      baseToken: { address: WSOL_MINT },
      quoteToken: { address: stableMint },
      priceUsd: '146.1',
      priceNative: '1',
      liquidity: { usd: 120_000 },
    },
  ]);
  assert.equal(result, 146.1);
});

test('SOL/USD is converted from a WSOL quote-token pool', () => {
  const result = selectSolUsdFromPairs([{
    chainId: 'solana',
    baseToken: { address: 'SomeTokenMint' },
    quoteToken: { address: WSOL_MINT },
    priceUsd: '0.05',
    priceNative: '0.0004',
    liquidity: { usd: 50_000 },
  }]);
  assert.equal(result, 125);
});

test('non-Solana, unrelated, non-liquid and malformed pairs are ignored', () => {
  assert.equal(selectSolUsdFromPairs([
    {
      chainId: 'ethereum',
      baseToken: { address: WSOL_MINT },
      priceUsd: '150',
      liquidity: { usd: 1_000_000 },
    },
    {
      chainId: 'solana',
      baseToken: { address: 'SomeTokenMint' },
      quoteToken: { address: stableMint },
      priceUsd: '2',
      priceNative: '1',
      liquidity: { usd: 1_000_000 },
    },
    {
      chainId: 'solana',
      baseToken: { address: WSOL_MINT },
      priceUsd: '150',
      liquidity: { usd: 0 },
    },
    {
      chainId: 'solana',
      baseToken: { address: WSOL_MINT },
      priceUsd: 'not-a-number',
      liquidity: { usd: 1_000 },
    },
  ]), null);
});
