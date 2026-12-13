import { DBC_CONFIG_ADDRESS } from '../src/config/launchpad.ts';
import { verifiedLaunchpadConfig } from './lib/launchpad.ts';

async function main() {
  if (!DBC_CONFIG_ADDRESS.trim()) {
    console.error('DBC_CONFIG_ADDRESS is empty.');
    console.error('A Meteora PoolConfig must be created by a partner-authorized wallet signer.');
    console.error('This script intentionally does not load or create a PARTNER_PRIVATE_KEY secret.');
    console.error('After an independently reviewed PoolConfig is created, set its public address in src/config/launchpad.ts and rerun this verification.');
    process.exitCode = 2;
    return;
  }
  const { address, config } = await verifiedLaunchpadConfig();
  console.log(JSON.stringify({
    state: 'verified',
    address,
    feeClaimer: config.feeClaimer,
    quoteMint: config.quoteMint,
    decimals: config.tokenDecimals,
    migrationOption: config.migrationOption,
    migrationQuoteThresholdRaw: config.migrationQuoteThresholdRaw.toString(),
    creatorTradingFeePercentage: config.creatorTradingFeePercentage,
    note: 'Read-only validation only. This script does not create or sign a PoolConfig transaction.',
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'PoolConfig verification failed.');
  process.exitCode = 1;
});
