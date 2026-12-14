import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWelpCurveConfig } from '../lib/launchpad/meteora-config.ts';

test('WELP DBC builder fixes the migration quote threshold at exactly 35 SOL', () => {
  const { config } = buildWelpCurveConfig();
  assert.equal(config.migrationQuoteThreshold.toString(), '35000000000');
});

test('WELP DBC builder encodes the 0.01 SOL pool creation fee and its declared 90/10 split', () => {
  const { config, poolCreationFeeSplit } = buildWelpCurveConfig();
  assert.equal(config.poolCreationFee.toString(), '10000000');
  assert.equal(poolCreationFeeSplit.partnerLamports, '9000000');
  assert.equal(poolCreationFeeSplit.meteoraLamports, '1000000');
  assert.equal(
    BigInt(poolCreationFeeSplit.partnerLamports) + BigInt(poolCreationFeeSplit.meteoraLamports),
    BigInt(config.poolCreationFee.toString()),
  );
});

test('WELP DBC builder uses 20% to approximately 1% exponential decay over 120 one-slot periods with factor 247', () => {
  const { config } = buildWelpCurveConfig();
  const fee = config.poolFees.baseFee;
  assert.equal(fee.baseFeeMode, 1);
  assert.equal(fee.firstFactor, 120);
  assert.equal(fee.secondFactor.toString(), '1');
  assert.equal(fee.thirdFactor.toString(), '247');
  assert.equal(fee.cliffFeeNumerator.toString(), '200000000');
});

test('WELP DBC builder allocates quote-token trading fees 50/50 and configures DAMM v2', () => {
  const { config } = buildWelpCurveConfig();
  assert.equal(config.creatorTradingFeePercentage, 50);
  assert.equal(config.partnerPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.creatorPermanentLockedLiquidityPercentage, 50);
  assert.equal(config.migrationOption, 1);
  assert.equal(config.collectFeeMode, 0);
  assert.equal(config.tokenDecimal, 6);
  assert.equal(config.tokenSupply.preMigrationTokenSupply.toString(), '1000000000000000');
  assert.equal(config.tokenSupply.postMigrationTokenSupply.toString(), '1000000000000000');
});

test('WELP DBC builder reserves base-token migration inventory without changing the 35 SOL quote trigger', () => {
  const { config } = buildWelpCurveConfig();
  const migrationBase = BigInt(config.migrationBaseThreshold.toString());
  const preMigrationSupply = BigInt(config.tokenSupply.preMigrationTokenSupply.toString());

  assert.ok(migrationBase > 0n, 'Meteora curve builder must include its base-token migration reserve');
  assert.ok(migrationBase < preMigrationSupply, 'migration base reserve must fit inside the fixed pre-migration supply');
  assert.equal(config.migrationQuoteThreshold.toString(), '35000000000', 'graduation trigger remains exactly 35 SOL of quote reserve');
});
