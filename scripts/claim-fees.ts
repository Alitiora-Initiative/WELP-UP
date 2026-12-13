import { formatBaseUnits } from '../lib/meteora-dbc.ts';
import { launchpadPools } from './lib/launchpad.ts';

async function main() {
  const { address, config, pools } = await launchpadPools();
  const partner = pools.reduce((sum, pool) => sum + BigInt(pool.partnerQuoteFeeRaw), 0n);
  const creator = pools.reduce((sum, pool) => sum + BigInt(pool.creatorQuoteFeeRaw), 0n);
  const protocol = pools.reduce((sum, pool) => sum + BigInt(pool.protocolQuoteFeeRaw), 0n);
  console.log(JSON.stringify({
    state: 'read_only_fee_scan',
    configAddress: address,
    feeClaimer: config.feeClaimer,
    poolCount: pools.length,
    partnerAccruedSol: formatBaseUnits(partner, 9),
    creatorAccruedSol: formatBaseUnits(creator, 9),
    protocolAccruedSol: formatBaseUnits(protocol, 9),
    claimsSubmitted: false,
    reason: 'The DBC SDK claim builders are not enabled until the dependency audit and Devnet claim simulations pass. This tool only reads on-chain accrued fee fields.',
  }, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'DBC fee scan failed.');
  process.exitCode = 1;
});
