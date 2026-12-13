import { Buffer } from 'node:buffer';
import {
  decodeBase58,
  decodeMeteoraPoolConfig,
  decodeMeteoraPoolTelemetry,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '../../lib/meteora-dbc.ts';
import { DBC_CONFIG_ADDRESS, PARTNER_FEE_CLAIMER } from '../../src/config/launchpad.ts';
import { heliusRpc } from './helius-rpc.ts';

type RpcAccount = { owner: string; executable: boolean; data: [string, string] };
type ProgramAccount = { pubkey: string; account: RpcAccount };

export async function verifiedLaunchpadConfig() {
  const address = DBC_CONFIG_ADDRESS.trim();
  if (!address) throw new Error('DBC_CONFIG_ADDRESS is empty in src/config/launchpad.ts. Create and verify a PoolConfig with a connected partner wallet first.');
  const bytes = decodeBase58(address);
  if (!bytes || bytes.length !== 32) throw new Error('DBC_CONFIG_ADDRESS is not a 32-byte Solana public key.');

  const response = await heliusRpc<{ value: RpcAccount | null }>('getAccountInfo', [
    address,
    { commitment: 'confirmed', encoding: 'base64' },
  ]);
  if (!response.value || response.value.executable) throw new Error('Configured PoolConfig account was not found or is executable.');
  const config = decodeMeteoraPoolConfig(
    response.value.owner,
    new Uint8Array(Buffer.from(response.value.data[0], 'base64')),
  );
  if (!config) throw new Error('Account owner, discriminator or layout does not match Meteora DBC PoolConfig.');
  if (PARTNER_FEE_CLAIMER && PARTNER_FEE_CLAIMER !== config.feeClaimer) {
    throw new Error('PARTNER_FEE_CLAIMER does not match the on-chain PoolConfig fee claimer.');
  }
  return { address, config };
}

export async function launchpadPools() {
  const { address, config } = await verifiedLaunchpadConfig();
  const accounts = await heliusRpc<ProgramAccount[]>('getProgramAccounts', [
    METEORA_DBC_PROGRAM_ID,
    {
      commitment: 'confirmed',
      encoding: 'base64',
      filters: [
        { dataSize: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
        { memcmp: { offset: METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET, bytes: address } },
      ],
      dataSlice: { offset: 0, length: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
    },
  ]);
  const pools = accounts.flatMap((entry) => {
    if (entry.account.executable) return [];
    const pool = decodeMeteoraPoolTelemetry(
      entry.pubkey,
      entry.account.owner,
      new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
      address,
      config.migrationQuoteThresholdRaw,
      config.tokenDecimals,
    );
    return pool ? [pool] : [];
  });
  return { address, config, pools };
}
