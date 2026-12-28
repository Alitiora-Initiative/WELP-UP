import { NextRequest, NextResponse } from 'next/server';
import { decodeBase58 } from '@/lib/meteora-dbc';
import { getDevnetCoinDetail } from '@/lib/server/devnet-pools';
import { DevnetRpcError } from '@/lib/server/devnet-rpc';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 10;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params;
  const decoded = decodeBase58(mint);
  if (!decoded || decoded.length !== 32) {
    return NextResponse.json({ network: 'devnet', state: 'invalid_mint', error: 'A valid Solana mint address is required.' }, { status: 400 });
  }

  try {
    const detail = await getDevnetCoinDetail(mint);
    if (!detail) {
      return NextResponse.json({ network: 'devnet', state: 'not_found', error: 'This mint is not one of the certified WELP Devnet test coins.' }, {
        status: 404,
        headers: { 'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=40' },
      });
    }
    return NextResponse.json({ state: detail.coin.migrated ? 'graduated_devnet' : 'bonding_curve_devnet', ...detail }, {
      headers: { 'Cache-Control': 'public, s-maxage=20, stale-while-revalidate=60, stale-if-error=120' },
    });
  } catch (error) {
    const status = error instanceof DevnetRpcError ? error.status : 503;
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    if (error instanceof DevnetRpcError && error.retryable) headers.set('Retry-After', '15');
    return NextResponse.json({
      network: 'devnet',
      state: 'rpc_unavailable',
      error: error instanceof Error ? error.message : 'Devnet coin telemetry is temporarily unavailable. No sample chart data was generated.',
    }, { status, headers });
  }
}
