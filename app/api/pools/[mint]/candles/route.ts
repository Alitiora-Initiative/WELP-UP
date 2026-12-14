import { NextRequest, NextResponse } from 'next/server';
import { GET as getPoolDetail } from '../route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const revalidate = 5;

type Candle = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volumeSol: number;
};

type PoolDetail = {
  state?: string;
  error?: string;
  candles?: Candle[];
  updatedAt?: string;
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params;
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) {
    return NextResponse.json({
      state: 'invalid_mint',
      error: 'A valid 32-byte Solana mint address is required.',
    }, { status: 400 });
  }

  try {
    const detailResponse = await getPoolDetail(request, context);
    const detail = await detailResponse.json() as PoolDetail;

    if (!detailResponse.ok) {
      return NextResponse.json(detail, {
        status: detailResponse.status,
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    if (!Array.isArray(detail.candles)) {
      return NextResponse.json({
        state: 'invalid_pool_detail',
        error: 'Pool detail did not return a sourced OHLCV candle array.',
      }, { status: 502, headers: { 'Cache-Control': 'no-store' } });
    }

    return NextResponse.json({
      state: detail.state,
      mint,
      candles: detail.candles,
      updatedAt: detail.updatedAt ?? new Date().toISOString(),
    }, {
      headers: { 'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=30' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Pool candles are unavailable.';
    return NextResponse.json({
      state: 'rpc_unavailable',
      error: message,
    }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
