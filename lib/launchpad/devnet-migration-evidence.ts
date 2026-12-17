export type DevnetTierMigrationEvidence = {
  tier: 'blitz' | 'titan';
  quoteReserveLamports: string;
  migrationThresholdLamports: string;
  progressBps: number;
  poolAlreadyMigrated: boolean;
  migrationInstructionCount: number;
  dbcMigrationInstructionCount: number;
};

export type DevnetTierMigrationResult = DevnetTierMigrationEvidence & {
  status: 'already_migrated' | 'builder_passed_below_threshold' | 'builder_passed_ready_not_submitted';
  builderPassed: boolean;
  migrationSubmitted: false;
};

export function classifyDevnetMigrationEvidence(
  evidence: DevnetTierMigrationEvidence,
): DevnetTierMigrationResult {
  const reserve = BigInt(evidence.quoteReserveLamports);
  const threshold = BigInt(evidence.migrationThresholdLamports);

  if (reserve < 0n || threshold <= 0n) {
    throw new RangeError('Devnet migration reserve must be non-negative and threshold must be positive.');
  }
  if (!Number.isSafeInteger(evidence.progressBps) || evidence.progressBps < 0 || evidence.progressBps > 10_000) {
    throw new RangeError('Devnet migration progress must be an integer between 0 and 10,000 basis points.');
  }
  if (!Number.isSafeInteger(evidence.migrationInstructionCount) || evidence.migrationInstructionCount < 0) {
    throw new RangeError('Devnet migration instruction count must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(evidence.dbcMigrationInstructionCount) || evidence.dbcMigrationInstructionCount < 0) {
    throw new RangeError('Devnet DBC migration instruction count must be a non-negative safe integer.');
  }

  if (evidence.poolAlreadyMigrated) {
    return { ...evidence, status: 'already_migrated', builderPassed: false, migrationSubmitted: false };
  }
  if (evidence.migrationInstructionCount < 1 || evidence.dbcMigrationInstructionCount < 1) {
    throw new Error('The Meteora SDK must return a non-empty transaction containing a DBC migration instruction.');
  }

  const thresholdReached = reserve >= threshold;
  return {
    ...evidence,
    status: thresholdReached ? 'builder_passed_ready_not_submitted' : 'builder_passed_below_threshold',
    builderPassed: true,
    migrationSubmitted: false,
  };
}
