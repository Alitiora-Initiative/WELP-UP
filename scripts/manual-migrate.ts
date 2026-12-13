import { decodeBase58, formatBaseUnits } from '../lib/meteora-dbc.ts';
import { launchpadPools } from './lib/launchpad.ts';

async function main() {
  const mint = process.argv[2]?.trim() ?? '';
  const mintBytes = decodeBase58(mint);
  if (!mintBytes || mintBytes.length !== 32) {
    throw new Error('Usage: npm run launchpad:migrate-check -- <base-mint>');
  }
  const { config, pools } = await launchpadPools();
  const pool = pools.find((item) => item.baseMint === mint);
  if (!pool) throw new Error('No VirtualPool for this mint was found under the configured DBC PoolConfig.');

  const ready = !pool.migrated && pool.quoteReserveRaw >= config.migrationQuoteThresholdRaw;
  console.log(JSON.stringify({
    state: pool.migrated ? 'already_migrated' : ready ? 'migration_threshold_reached' : 'below_migration_threshold',
    mint,
    poolAddress: pool.poolAddress,
    quoteReserveSol: pool.quoteReserve,
    migrationThresholdSol: formatBaseUnits(config.migrationQuoteThresholdRaw, 9),
    progressBps: pool.progressBps,
    migrationReady: ready,
    migrationSubmitted: false,
    note: 'This is a read-only preflight. No migration transaction is built, signed or submitted.',
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Migration preflight failed.');
  process.exitCode = 1;
});
