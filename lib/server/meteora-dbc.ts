import 'server-only';
import { Buffer } from 'node:buffer';
import { decodeBase58, decodeMeteoraPoolConfig, formatBaseUnits, METEORA_DBC_WSOL_MINT, type MeteoraDbcPoolConfig } from '@/lib/meteora-dbc';
import { solanaRpc } from '@/lib/server/solana-rpc';

type RpcAccountInfo = { owner: string; executable: boolean; data: [string, string] };
type RpcAccountResult = { value: RpcAccountInfo | null };
type SnapshotErrorState = 'not_configured' | 'invalid_address' | 'not_found' | 'invalid_account' | 'unsupported_config' | 'rpc_unavailable';

export type MeteoraDbcConfigSnapshot =
  | { ok: true; address: string; config: MeteoraDbcPoolConfig; migrationQuoteThreshold: string; launchEnabled: false; transactionReadiness: 'disabled'; blockers: string[] }
  | { ok: false; state: SnapshotErrorState; error: string; launchEnabled: false; transactionReadiness: 'disabled'; blockers: string[] };

const blockers = [
  'The browser-side DBC SDK transaction builders and pre-sign simulation are implemented, but the complete Devnet launch-to-graduation lifecycle has not been certified.',
  'The active partner PoolConfig still requires independent review of its fee schedule, creator/partner split, migration threshold and DAMM v2 LP-lock settings.',
  'The production PoolConfig and all fee, curve, migration and LP-lock parameters require independent review.',
];

function fail(state: SnapshotErrorState, error: string, extra: string[] = []): MeteoraDbcConfigSnapshot {
  return { ok: false, state, error, launchEnabled: false, transactionReadiness: 'disabled', blockers: [...blockers, ...extra] };
}

export async function getMeteoraDbcConfigSnapshot(): Promise<MeteoraDbcConfigSnapshot> {
  const address = process.env.METEORA_DBC_CONFIG_ADDRESS?.trim() ?? '';
  if (!address) return fail('not_configured', 'METEORA_DBC_CONFIG_ADDRESS is not configured. DBC account discovery is disabled.');

  const addressBytes = decodeBase58(address);
  if (!addressBytes || addressBytes.length !== 32) return fail('invalid_address', 'METEORA_DBC_CONFIG_ADDRESS must be a valid 32-byte Solana public key.');

  try {
    const response = await solanaRpc<RpcAccountResult>('getAccountInfo', [address, { encoding: 'base64', commitment: 'confirmed' }]);
    if (!response.value) return fail('not_found', 'The configured DBC PoolConfig account does not exist on the selected Solana RPC network.');

    const account = response.value;
    if (account.executable || !Array.isArray(account.data) || typeof account.data[0] !== 'string') {
      return fail('invalid_account', 'The configured address is not a readable DBC PoolConfig account.');
    }

    const config = decodeMeteoraPoolConfig(account.owner, new Uint8Array(Buffer.from(account.data[0], 'base64')));
    if (!config) return fail('invalid_account', 'The account owner, discriminator or data layout does not match the published Meteora DBC PoolConfig.');

    const unsupported: string[] = [];
    if (config.quoteMint !== METEORA_DBC_WSOL_MINT) unsupported.push('This discovery release supports only WSOL-quoted configs.');
    if (config.migrationOption !== 1) unsupported.push('The configured migration option is not DAMM v2.');
    if (config.fixedTokenSupplyFlag !== 1) unsupported.push('The configured pool does not declare fixed token supply.');
    if (config.migrationQuoteThresholdRaw <= 0n) unsupported.push('The migration quote threshold is zero or invalid.');
    if (unsupported.length) return fail('unsupported_config', 'The PoolConfig is valid but does not match the current WELP DBC discovery profile.', unsupported);

    return {
      ok: true,
      address,
      config,
      migrationQuoteThreshold: formatBaseUnits(config.migrationQuoteThresholdRaw, 9),
      launchEnabled: false,
      transactionReadiness: 'disabled',
      blockers,
    };
  } catch (error) {
    return fail('rpc_unavailable', error instanceof Error ? error.message : 'The DBC PoolConfig could not be checked against Solana RPC.');
  }
}
