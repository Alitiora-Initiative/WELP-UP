import { NextResponse } from 'next/server';
import { getDevnetCoinDirectory } from '@/lib/server/devnet-pools';
import { DevnetRpcError } from '@/lib/server/devnet-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 10;

export async function GET() {
  try {
    const directory = await getDevnetCoinDirectory();
    return NextResponse.json(directory, {
      headers: { 'Cache-Control': 'public, s-maxage=10, stale-while-revalidate=20' },
    });
  } catch (error) {
    const status = error instanceof DevnetRpcError ? error.status : 503;
    return NextResponse.json({
      network: 'devnet',
      state: 'rpc_unavailable',
      total: 0,
      coins: [],
      errors: [{ tier: 'all', error: error instanceof Error ? error.message : 'Devnet coin directory is unavailable.' }],
      updatedAt: new Date().toISOString(),
    }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
