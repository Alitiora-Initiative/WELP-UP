import 'server-only';

import { Buffer } from 'node:buffer';
import {
  decodeBase58,
  decodeMeteoraPoolConfig,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_WSOL_MINT,
  type MeteoraDbcPoolConfig,
} from '@/lib/meteora-dbc';
import { DBC_CONFIG_ADDRESS, LAUNCHPAD_TARGETS, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';

type RpcAccountInfo = {
  owner: string;
  executable: boolean;
  data: [string, string];
};

type SnapshotErrorState =
  | 'not_configured'
  | 'invalid_address'
  | 'not_found'
  | 'invalid_account'
  | 'unsupported_config'
  | 'rpc_unavailable';

export type LaunchpadConfigSnapshot =
  | {
      ok: true;
      state: 'ready';
      address: string;
      partnerFeeClaimer: string;
      config: MeteoraDbcPoolConfig;
      migrationQuoteThresholdSol: string;
      launchTransactionsEnabled: false;
      blockers: string[];
    }
  | {
      ok: false;
      state: SnapshotErrorState;
      error: string;
      address: string;
      partnerFeeClaimer: string;
      launchTransactionsEnabled: false;
      blockers: string[];
    };

const transactionBlockers = [
  'Meteora transaction builders are not enabled: the current DBC SDK dependency graph must pass production dependency and secret-scanning gates.',
  'Pool creation, first-buy, swaps, fee claims and DAMM v2 migration still require end-to-end Devnet simulation with the exact verified PoolConfig.',
  'The operator must independently verify fee scheduling, token supply, creator/partner fee routing and post-migration permanent-lock allocations.',
];

function fail(
  state: SnapshotErrorState,
  error: string,
  extra: string[] = [],
): LaunchpadConfigSnapshot {
  return {
    ok: false,
    state,
    error,
    address: DBC_CONFIG_ADDRESS,
    partnerFeeClaimer: PARTNER_FEE_CLAIMER,
    launchTransactionsEnabled: false,
    blockers: [...transactionBlockers, ...extra],
  };
}

export async function getLaunchpadConfigSnapshot(): Promise<LaunchpadConfigSnapshot> {
  const address = DBC_CONFIG_ADDRESS.trim();
  const configuredClaimer = PARTNER_FEE_CLAIMER.trim();

  if (!address) {
    return fail(
      'not_configured',
      'DBC_CONFIG_ADDRESS is empty in src/config/launchpad.ts. Live DBC discovery stays empty until a verified partner PoolConfig address is supplied.',
    );
  }

  const addressBytes = decodeBase58(address);
  if (!addressBytes || addressBytes.length !== 32) {
    return fail('invalid_address', 'DBC_CONFIG_ADDRESS must be a valid 32-byte Solana public key.');
  }

  try {
    const response = await launchpadRpc<{ value: RpcAccountInfo | null }>(
      'getAccountInfo',
      [address, { encoding: 'base64', commitment: 'confirmed' }],
    );
    if (!response.value) {
      return fail('not_found', 'The configured DBC PoolConfig account does not exist on the configured Helius RPC network.');
    }

    const account = response.value;
    if (account.executable || !Array.isArray(account.data) || typeof account.data[0] !== 'string') {
      return fail('invalid_account', 'The configured address is not a readable DBC PoolConfig account.');
    }

    const config = decodeMeteoraPoolConfig(
      account.owner,
      new Uint8Array(Buffer.from(account.data[0], 'base64')),
    );
    if (!config || account.owner !== METEORA_DBC_PROGRAM_ID) {
      return fail('invalid_account', 'Account owner, discriminator or layout does not match the published Meteora DBC PoolConfig.');
    }

    const effectiveClaimer = configuredClaimer || config.feeClaimer;
    const unsupported: string[] = [];
    if (config.quoteMint !== METEORA_DBC_WSOL_MINT) unsupported.push('The current WELP launch profile requires WSOL as quote mint.');
    if (config.migrationOption !== 1) unsupported.push('The PoolConfig does not migrate to DAMM v2.');
    if (config.tokenDecimals !== LAUNCHPAD_TARGETS.tokenDecimals) unsupported.push('The PoolConfig token decimals do not match the six-decimal launch profile.');
    if (config.fixedTokenSupplyFlag !== 1) unsupported.push('The PoolConfig does not declare fixed token supply.');
    if (config.creatorTradingFeePercentage !== LAUNCHPAD_TARGETS.creatorTradingFeeSharePercent) unsupported.push('The creator trading-fee share does not match the configured 50/50 partner split.');
    if (config.migrationQuoteThresholdRaw !== BigInt(LAUNCHPAD_TARGETS.migrationQuoteThresholdLamports)) {
      unsupported.push('The PoolConfig migration quote threshold is not exactly 35 SOL.');
    }
    if (configuredClaimer && configuredClaimer !== config.feeClaimer) {
      unsupported.push('PARTNER_FEE_CLAIMER does not match the fee claimer decoded from PoolConfig.');
    }
    if (unsupported.length) {
      return fail('unsupported_config', 'A valid PoolConfig exists, but it does not match the current WELP launch specification.', unsupported);
    }

    return {
      ok: true,
      state: 'ready',
      address,
      partnerFeeClaimer: effectiveClaimer,
      config,
      migrationQuoteThresholdSol: formatBaseUnits(config.migrationQuoteThresholdRaw, 9),
      launchTransactionsEnabled: false,
      blockers: transactionBlockers,
    };
  } catch (error) {
    if (error instanceof LaunchpadRpcError) {
      return fail('rpc_unavailable', error.message);
    }
    return fail('rpc_unavailable', 'The DBC PoolConfig could not be verified against Helius RPC.');
  }
}
