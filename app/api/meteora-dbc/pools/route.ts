import { Buffer } from 'node:buffer';
import { NextResponse } from 'next/server';
import {
  decodeMeteoraVirtualPool,
  formatBaseUnits,
  METEORA_DBC_PROGRAM_ID,
  METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET,
  METEORA_DBC_VIRTUAL_POOL_DATA_SIZE,
} from '@/lib/meteora-dbc';
import { getMeteoraDbcConfigSnapshot } from '@/lib/server/meteora-dbc';
import { solanaRpc } from '@/lib/server/solana-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_POOLS = 250;
type RpcProgramAccount = {
  pubkey: string;
  account: { owner: string; executable: boolean; data: [string, string] };
};

export async function GET() {
  const snapshot = await getMeteoraDbcConfigSnapshot();
  if (!snapshot.ok) {
    return NextResponse.json({
      error: snapshot.error,
      state: snapshot.state,
      active: [],
      nearGraduation: [],
      graduated: [],
      total: 0,
      truncated: false,
      updatedAt: new Date().toISOString(),
    }, {
      status: snapshot.state === 'not_configured' ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  try {
    const accounts = await solanaRpc<RpcProgramAccount[]>('getProgramAccounts', [
      METEORA_DBC_PROGRAM_ID,
      {
        commitment: 'confirmed',
        encoding: 'base64',
        filters: [
          { dataSize: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
          { memcmp: { offset: METEORA_DBC_VIRTUAL_POOL_CONFIG_OFFSET, bytes: snapshot.address } },
        ],
        dataSlice: { offset: 0, length: METEORA_DBC_VIRTUAL_POOL_DATA_SIZE },
      },
    ], 20_000);

    const decoded = accounts.flatMap((entry) => {
      if (entry.account.executable || !Array.isArray(entry.account.data) || typeof entry.account.data[0] !== 'string') return [];
      const pool = decodeMeteoraVirtualPool(
        entry.pubkey,
        entry.account.owner,
        new Uint8Array(Buffer.from(entry.account.data[0], 'base64')),
        snapshot.address,
        snapshot.config.migrationQuoteThresholdRaw,
      );
      return pool ? [pool] : [];
    });

    decoded.sort((left, right) => {
      if (left.migrated !== right.migrated) return left.migrated ? 1 : -1;
      return right.progressBps - left.progressBps;
    });

    const visible = decoded.slice(0, MAX_POOLS).map((pool) => ({
      poolAddress: pool.poolAddress,
      configAddress: pool.configAddress,
      creator: pool.creator,
      baseMint: pool.baseMint,
      baseReserveRaw: pool.baseReserveRaw.toString(),
      baseReserveTokens: formatBaseUnits(pool.baseReserveRaw, snapshot.config.tokenDecimals),
      quoteReserveRaw: pool.quoteReserveRaw.toString(),
      quoteReserveSol: pool.quoteReserve,
      progressBps: pool.progressBps,
      progressPercent: (pool.progressBps / 100).toFixed(2),
      migrated: pool.migrated,
      poolKind: pool.poolKind,
    }));

    return NextResponse.json({
      configAddress: snapshot.address,
      migrationQuoteThresholdSol: snapshot.migrationQuoteThreshold,
      total: decoded.length,
      truncated: decoded.length > MAX_POOLS,
      active: visible.filter((pool) => !pool.migrated && pool.progressBps < 8_000),
      nearGraduation: visible.filter((pool) => !pool.migrated && pool.progressBps >= 8_000),
      graduated: visible.filter((pool) => pool.migrated),
      updatedAt: new Date().toISOString(),
    }, { headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' } });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Meteora DBC pool data is unavailable.',
      active: [],
      nearGraduation: [],
      graduated: [],
      updatedAt: new Date().toISOString(),
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
