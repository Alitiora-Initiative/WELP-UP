import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessWelpMigrationPolicy,
  METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS,
} from '../lib/launchpad/meteora-migration-policy.ts';

const base = {
  cluster: 'mainnet-beta',
  migrationOption: 1,
  quoteMint: 'So11111111111111111111111111111111111111112',
  migrationQuoteThresholdLamports: '14617236932',
  partnerPermanentLockedLiquidityPercentage: 50,
  creatorPermanentLockedLiquidityPercentage: 50,
  partnerLiquidityPercentage: 0,
  creatorLiquidityPercentage: 0,
  partnerVestingPercentage: 0,
  creatorVestingPercentage: 0,
};

test('Blitz config reports DAMM v2 and 50/50 permanent-lock target without claiming a position exists', () => {
  const policy = assessWelpMigrationPolicy(base);
  assert.equal(policy.destination, 'DAMM_V2');
  assert.equal(policy.onChainMigrationConfigured, true);
  assert.equal(policy.migrationQuoteThresholdSol, '14.617236932');
  assert.equal(policy.lpAllocation.matchesWelpConfiguredTarget, true);
  assert.equal(policy.lpAllocation.isConfigurationOnly, true);
  assert.equal(policy.lpAllocation.actualPositionLockVerified, false);
  assert.equal(policy.keeper.publishedWsolThresholdMatches, false);
  assert.equal(policy.keeper.automaticEligibilityVerified, false);
  assert.equal(policy.welpManualMigrationSubmissionEnabled, false);
  assert.equal(policy.welpDammV2PositionFeeClaimsEnabled, false);
});

test('Titan custom threshold differs from Meteora’s published 10 SOL WSOL keeper row', () => {
  const policy = assessWelpMigrationPolicy({ ...base, migrationQuoteThresholdLamports: '30995538807' });
  assert.equal(policy.migrationQuoteThresholdSol, '30.995538807');
  assert.equal(policy.keeper.publishedWsolThresholdLamports, METEORA_MAINNET_WSOL_KEEPER_THRESHOLD_LAMPORTS);
  assert.equal(policy.keeper.publishedWsolThresholdMatches, false);
  assert.equal(policy.keeper.assessment, 'does_not_match_published_wsol_threshold');
  assert.match(policy.keeper.note, /additional conditional keeper rules/);
});

test('10 SOL Mainnet WSOL threshold matches only the published row, not final keeper execution proof', () => {
  const policy = assessWelpMigrationPolicy({ ...base, migrationQuoteThresholdLamports: '10000000000' });
  assert.equal(policy.keeper.publishedWsolThresholdMatches, true);
  assert.equal(policy.keeper.assessment, 'matches_published_wsol_threshold');
  assert.equal(policy.keeper.automaticEligibilityVerified, false);
  assert.equal(policy.lpAllocation.actualPositionLockVerified, false);
});

test('Devnet and non-DAMM configs are never reported as Mainnet keeper matches', () => {
  assert.equal(assessWelpMigrationPolicy({ ...base, cluster: 'devnet' }).keeper.assessment, 'not_mainnet');
  const noDamm = assessWelpMigrationPolicy({ ...base, migrationOption: 0 });
  assert.equal(noDamm.keeper.assessment, 'damm_v2_not_configured');
  assert.equal(noDamm.onChainMigrationConfigured, false);
});

test('mismatched LP allocation never becomes permanent-lock evidence', () => {
  const policy = assessWelpMigrationPolicy({ ...base, partnerPermanentLockedLiquidityPercentage: 40, partnerLiquidityPercentage: 10 });
  assert.equal(policy.lpAllocation.matchesWelpConfiguredTarget, false);
  assert.equal(policy.lpAllocation.actualPositionLockVerified, false);
});
