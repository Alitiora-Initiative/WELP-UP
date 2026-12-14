import assert from 'node:assert/strict';
import test from 'node:test';
import { getDevnetCertifiedTokenMetadata } from '../lib/launchpad/devnet-certified-metadata.ts';

const signature = '2'.repeat(88);
const certification = {
  status: 'passed',
  network: 'devnet',
  migrationSubmitted: false,
  poolConfigAddress: 'BlitzConfig1111111111111111111111111111111',
  poolAddress: 'BlitzPool11111111111111111111111111111111',
  token: { name: 'WELP Blitz Devnet Stage 1', symbol: 'WELPBZ', mint: 'BlitzMint1111111111111111111111111111111' },
  titanPoolConfigAddress: 'TitanConfig111111111111111111111111111111',
  titanPoolAddress: 'TitanPool1111111111111111111111111111111',
  titanToken: { name: 'WELP Titan Devnet Stage 1', symbol: 'WELPTN', mint: 'TitanMint1111111111111111111111111111111' },
  transactions: {
    createPoolAndFirstBuy: signature,
    followUpBuy: signature,
    sell: signature,
    partnerFeeClaim: signature,
    creatorFeeClaim: signature,
    titanCreatePoolAndFirstBuy: signature,
    titanFollowUpBuy: signature,
    titanSell: signature,
    titanPartnerFeeClaim: signature,
    titanCreatorFeeClaim: signature,
  },
};

test('uses passed Blitz certification metadata only for the exact config, pool and mint', () => {
  assert.deepEqual(
    getDevnetCertifiedTokenMetadata('devnet', [certification], {
      tier: 'blitz',
      configAddress: certification.poolConfigAddress,
      poolAddress: certification.poolAddress,
      baseMint: certification.token.mint,
    }),
    { name: 'WELP Blitz Devnet Stage 1', symbol: 'WELPBZ' },
  );
});

test('uses passed Titan certification metadata only for the exact config, pool and mint', () => {
  assert.deepEqual(
    getDevnetCertifiedTokenMetadata('devnet', [certification], {
      tier: 'titan',
      configAddress: certification.titanPoolConfigAddress,
      poolAddress: certification.titanPoolAddress,
      baseMint: certification.titanToken.mint,
    }),
    { name: 'WELP Titan Devnet Stage 1', symbol: 'WELPTN' },
  );
});

test('never applies Devnet certification labels to Mainnet pools', () => {
  assert.equal(
    getDevnetCertifiedTokenMetadata('mainnet-beta', [certification], {
      tier: 'blitz',
      configAddress: certification.poolConfigAddress,
      poolAddress: certification.poolAddress,
      baseMint: certification.token.mint,
    }),
    null,
  );
});

test('rejects any mismatched pool identity or incomplete certification evidence', () => {
  const identity = {
    tier: 'titan' as const,
    configAddress: certification.titanPoolConfigAddress,
    poolAddress: certification.titanPoolAddress,
    baseMint: certification.titanToken.mint,
  };
  assert.equal(
    getDevnetCertifiedTokenMetadata('devnet', [certification], { ...identity, poolAddress: certification.poolAddress }),
    null,
  );
  assert.equal(
    getDevnetCertifiedTokenMetadata('devnet', [{ ...certification, status: 'pending' }], identity),
    null,
  );
  assert.equal(
    getDevnetCertifiedTokenMetadata('devnet', [{ ...certification, migrationSubmitted: true }], identity),
    null,
  );
  assert.equal(
    getDevnetCertifiedTokenMetadata('devnet', [{
      ...certification,
      transactions: { ...certification.transactions, titanSell: null },
    }], identity),
    null,
  );
});
