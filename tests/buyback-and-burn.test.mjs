import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isMainnetDbcBuybackAllowed } from '../src/config/launchpad.ts';
import {
  buildWelpBuybackAndBurnConfig,
  calculateWelpBuybackContributionPlan,
  formatWelpBuybackGrossFeeEquivalentPercent,
  validateWelpBuybackAndBurnConfig,
} from '../lib/launchpad/buyback-and-burn.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('BLITZ and TITAN start with independent, disabled Buyback & Burn defaults', () => {
  for (const tier of ['blitz', 'titan']) {
    const config = buildWelpBuybackAndBurnConfig(tier);
    assert.equal(config.tier, tier);
    assert.equal(config.enabled, false);
    assert.equal(config.creatorAllocationBps, 2_500);
    assert.equal(config.partnerAllocationBps, 2_500);
    assert.equal(config.burnPurchasedTokensBps, 10_000);
    assert.equal(config.executionMode, 'manual-wallet-approval');
    assert.deepEqual(validateWelpBuybackAndBurnConfig(config, tier), config);
  }
});

test('each 25% contribution equals 10% of gross DBC trading fees under the current 40/40 split', () => {
  assert.equal(formatWelpBuybackGrossFeeEquivalentPercent('creator'), '10.00');
  assert.equal(formatWelpBuybackGrossFeeEquivalentPercent('partner'), '10.00');
});

test('configuration rejects unknown tiers, fields, altered economics and mismatched pool tiers', () => {
  assert.throws(() => buildWelpBuybackAndBurnConfig('launch'), RangeError);
  assert.throws(() => validateWelpBuybackAndBurnConfig({
    ...buildWelpBuybackAndBurnConfig('blitz', true),
    extraField: true,
  }), RangeError);
  assert.throws(() => validateWelpBuybackAndBurnConfig({
    ...buildWelpBuybackAndBurnConfig('blitz', true),
    creatorAllocationBps: 3_000,
  }), RangeError);
  assert.throws(() => validateWelpBuybackAndBurnConfig(
    buildWelpBuybackAndBurnConfig('titan', true),
    'blitz',
  ), RangeError);
});

test('buyback plan caps each wallet to 25% of its own earned fee share and current claimable amount', () => {
  const config = buildWelpBuybackAndBurnConfig('blitz', true);
  const plan = calculateWelpBuybackContributionPlan({
    config,
    contributor: 'creator',
    lifetimeFeeShareEarnedLamports: '400000000',
    verifiedBuybackSpendLamports: '20000000',
    currentlyClaimableFeeShareLamports: '90000000',
    maximumSpendLamports: '50000000',
    minimumSpendLamports: '1000000',
  });
  assert.equal(plan.targetAllocationLamports, '100000000');
  assert.equal(plan.remainingAllocationLamports, '80000000');
  assert.equal(plan.eligibleSpendLamports, '50000000');
  assert.equal(plan.canPrepareTransaction, true);
  assert.equal(plan.blockedReason, null);
});

test('buyback plan never exceeds the current accrued fee balance or per-transaction cap', () => {
  const config = buildWelpBuybackAndBurnConfig('titan', true);
  const plan = calculateWelpBuybackContributionPlan({
    config,
    contributor: 'partner',
    lifetimeFeeShareEarnedLamports: 400_000_000n,
    verifiedBuybackSpendLamports: 20_000_000n,
    currentlyClaimableFeeShareLamports: 30_000_000n,
    maximumSpendLamports: 50_000_000n,
    minimumSpendLamports: 1n,
  });
  assert.equal(plan.eligibleSpendLamports, '30000000');
  assert.equal(plan.canPrepareTransaction, true);
});

test('feature-disabled plans are visible for planning but cannot prepare a transaction', () => {
  const plan = calculateWelpBuybackContributionPlan({
    config: buildWelpBuybackAndBurnConfig('blitz'),
    contributor: 'creator',
    lifetimeFeeShareEarnedLamports: '400000000',
    verifiedBuybackSpendLamports: '0',
    currentlyClaimableFeeShareLamports: '100000000',
  });
  assert.equal(plan.eligibleSpendLamports, '100000000');
  assert.equal(plan.canPrepareTransaction, false);
  assert.equal(plan.blockedReason, 'feature-disabled');
});

test('buyback plan blocks zero and sub-minimum contributions', () => {
  const config = buildWelpBuybackAndBurnConfig('blitz', true);
  const exhausted = calculateWelpBuybackContributionPlan({
    config,
    contributor: 'creator',
    lifetimeFeeShareEarnedLamports: '400000000',
    verifiedBuybackSpendLamports: '100000000',
    currentlyClaimableFeeShareLamports: '100000000',
  });
  assert.equal(exhausted.eligibleSpendLamports, '0');
  assert.equal(exhausted.canPrepareTransaction, false);
  assert.equal(exhausted.blockedReason, 'no-remaining-allocation');

  const belowMinimum = calculateWelpBuybackContributionPlan({
    config,
    contributor: 'creator',
    lifetimeFeeShareEarnedLamports: '400000000',
    verifiedBuybackSpendLamports: '90000000',
    currentlyClaimableFeeShareLamports: '10000000',
    minimumSpendLamports: '20000000',
  });
  assert.equal(belowMinimum.eligibleSpendLamports, '10000000');
  assert.equal(belowMinimum.canPrepareTransaction, false);
  assert.equal(belowMinimum.blockedReason, 'below-minimum');
});

test('buyback policy rejects corrupted accounting and non-canonical lamport values', () => {
  const config = buildWelpBuybackAndBurnConfig('titan', true);
  assert.throws(() => calculateWelpBuybackContributionPlan({
    config,
    contributor: 'creator',
    lifetimeFeeShareEarnedLamports: '100',
    verifiedBuybackSpendLamports: '26',
    currentlyClaimableFeeShareLamports: '50',
  }), /exceeds this contributor allocation target/);
  assert.throws(() => calculateWelpBuybackContributionPlan({
    config,
    contributor: 'partner',
    lifetimeFeeShareEarnedLamports: '100',
    verifiedBuybackSpendLamports: '0',
    currentlyClaimableFeeShareLamports: '101',
  }), /exceeds verified lifetime fee share earned/);
  for (const invalid of ['-1', '1.5', '01', '', '1e6']) {
    assert.throws(() => calculateWelpBuybackContributionPlan({
      config,
      contributor: 'creator',
      lifetimeFeeShareEarnedLamports: invalid,
      verifiedBuybackSpendLamports: '0',
      currentlyClaimableFeeShareLamports: '0',
    }));
  }
});

test('Mainnet Buyback & Burn stays disabled for both tiers and both funding sources', () => {
  const config = read('src/config/launchpad.ts');
  assert.match(config, /MAINNET_DBC_BUYBACK_ENABLED = false/);
  assert.match(config, /MAINNET_DBC_CREATOR_BUYBACK_ENABLED = false/);
  assert.match(config, /MAINNET_DBC_PARTNER_BUYBACK_ENABLED = false/);
  assert.match(config, /blitz: false,[\s\S]*titan: false/);
  assert.match(config, /export function isMainnetDbcBuybackAllowed/);
  for (const tier of ['blitz', 'titan']) {
    assert.equal(isMainnetDbcBuybackAllowed(tier, 'creator'), false);
    assert.equal(isMainnetDbcBuybackAllowed(tier, 'partner'), false);
  }
});
