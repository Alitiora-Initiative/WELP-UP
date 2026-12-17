import test from 'node:test';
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
