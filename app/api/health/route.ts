import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Process-liveness endpoint for deployment and CI readiness checks.
 *
 * This route deliberately does not contact Solana RPC, decode a PoolConfig,
 * or require any optional provider credentials. RPC-backed readiness is
 * reported by the protocol status and pool endpoints instead.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'welp-up',
      checkedAt: new Date().toISOString(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
