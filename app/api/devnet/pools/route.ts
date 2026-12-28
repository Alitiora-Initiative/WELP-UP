import { NextResponse } from 'next/server';
import { getDevnetCoinDirectory } from '@/lib/server/devnet-pools';
import { DevnetRpcError } from '@/lib/server/devnet-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 10;

export async function GET() {
  try {
    const directory = await getDevnetCoinDirectory();
    if (directory.state === 'rpc_unavailable') {
      const headers = new Headers({ 'Cache-Control': 'no-store' });
      headers.set('Retry-After', '15');
      return NextResponse.json(directory, { status: 503, headers });
    }
    return NextResponse.json(directory, {
      headers: { 'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60, stale-if-error=120' },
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
