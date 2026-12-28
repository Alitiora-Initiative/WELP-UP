import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { classifyDevnetMigrationEvidence } from '../lib/launchpad/devnet-migration-evidence.ts';

function evidence(overrides = {}) {
  return {
    tier: 'blitz',
    quoteReserveLamports: '14617236932',
    migrationThresholdLamports: '14617236932',
    progressBps: 10_000,
    poolAlreadyMigrated: false,
    migrationInstructionCount: 8,
    dbcMigrationInstructionCount: 1,
    ...overrides,
  };
}

test('Devnet migration builder pass is distinct from a submitted migration', () => {
  const result = classifyDevnetMigrationEvidence(evidence());
  assert.equal(result.status, 'builder_passed_ready_not_submitted');
  assert.equal(result.builderPassed, true);
  assert.equal(result.migrationSubmitted, false);
});

test('existing pool below threshold can pass SDK builder check without claiming graduation', () => {
  const result = classifyDevnetMigrationEvidence(evidence({
    quoteReserveLamports: '100000000',
    migrationThresholdLamports: '14617236932',
    progressBps: 68,
  }));
  assert.equal(result.status, 'builder_passed_below_threshold');
  assert.equal(result.builderPassed, true);
  assert.equal(result.migrationSubmitted, false);
});

test('already migrated pools do not report another builder or submission', () => {
  const result = classifyDevnetMigrationEvidence(evidence({
    poolAlreadyMigrated: true,
    migrationInstructionCount: 0,
    dbcMigrationInstructionCount: 0,
  }));
  assert.equal(result.status, 'already_migrated');
  assert.equal(result.builderPassed, false);
  assert.equal(result.migrationSubmitted, false);
});

test('migration evidence fails closed for empty or non-DBC transaction builders', () => {
  assert.throws(() => classifyDevnetMigrationEvidence(evidence({
    migrationInstructionCount: 0,
    dbcMigrationInstructionCount: 0,
  })), /non-empty transaction/);
  assert.throws(() => classifyDevnetMigrationEvidence(evidence({
    migrationInstructionCount: 8,
    dbcMigrationInstructionCount: 0,
  })), /DBC migration instruction/);
});

test('migration evidence rejects invalid reserves, thresholds and progress', () => {
  assert.throws(() => classifyDevnetMigrationEvidence(evidence({
    quoteReserveLamports: '-1',
  })), /reserve/);
  assert.throws(() => classifyDevnetMigrationEvidence(evidence({
    migrationThresholdLamports: '0',
  })), /threshold/);
  assert.throws(() => classifyDevnetMigrationEvidence(evidence({
    progressBps: 10_001,
  })), /progress/);
});

test('funded Blitz migration is recorded publicly without enabling Mainnet transaction gates', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const archive = JSON.parse(read('public/launchpad/devnet-certifications.json'));
  const record = archive.forcedMigrationTests.find((item) => item.workflowRunId === 50061480027);
  const page = read('components/DevnetEvidencePage.tsx');
  const status = read('app/api/status/route.ts');
  const compatibilityStatus = read('app/api/meteora-dbc/status/route.ts');

  assert.ok(record, 'successful funded Blitz migration must be archived');
  assert.equal(record.network, 'devnet');
  assert.equal(record.tier, 'blitz');
  assert.equal(record.migrationSubmitted, true);
  assert.equal(record.buySpentSol, '0');
  assert.equal(record.finalQuoteReserveSol, '14.617236933');
  assert.equal(record.migrationThresholdSol, '14.617236932');
  assert.equal(record.dammV2.positionCount, 2);
  assert.equal(record.dammV2.unlockedLiquidity, '0');
  assert.equal(record.dammV2.vestedLiquidity, '0');
  assert.match(page, /ForcedMigrationCard/);
  assert.match(page, /DEVNET · FUNDED MIGRATION TEST/);
  assert.match(page, /This certifies the Blitz test pool only—not Titan or any Mainnet pool/);
  assert.match(status, /mainnetMigrationEnabled: false/);
  assert.match(status, /devnetMigrationVerified/);
  assert.match(compatibilityStatus, /tradingTransactionsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED && MAINNET_DBC_SELLS_ENABLED/);
  assert.match(compatibilityStatus, /feeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && \(/);
  assert.match(compatibilityStatus, /dammV2PositionFeeClaimsEnabled: false/);
  assert.match(compatibilityStatus, /dammV2MigrationEnabled: false/);
});
