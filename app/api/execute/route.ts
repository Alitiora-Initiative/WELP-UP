import { NextRequest, NextResponse } from 'next/server';
import { executeOrder } from '@/lib/jupiter';
import { WELP_FEE_POLICY } from '@/lib/server/fee-policy';
import { getFinalizedSignatureStatus } from '@/lib/server/solana-rpc';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (process.env.SOLANA_CLUSTER === 'devnet') {
    return NextResponse.json({ error: 'Jupiter Swap API v2 execution is mainnet-only. Devnet execution is not configured.' }, { status: 422 });
  }
  if (!WELP_FEE_POLICY.collectionEnabled) {
    return NextResponse.json({ error: 'WELP fee routing is not configured. Swap execution is disabled until a referral account is configured.' }, { status: 503 });
  }
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }
  const signedTransaction = typeof body.signedTransaction === 'string' ? body.signedTransaction : '';
  const requestId = typeof body.requestId === 'string' ? body.requestId : '';
  if (!signedTransaction || signedTransaction.length > 200_000 || !/^[A-Za-z0-9+/=_-]+$/.test(signedTransaction) || !/^[A-Za-z0-9_-]{8,256}$/.test(requestId)) {
    return NextResponse.json({ error: 'Signed order or order ID is invalid.' }, { status: 400 });
  }

  try {
    const result = await executeOrder(signedTransaction, requestId);
    if (result.status !== 'Success' || typeof result.signature !== 'string') {
      return NextResponse.json({ error: 'Jupiter did not confirm the swap.', status: result.status ?? 'Failed' }, { status: 502 });
    }
    const finalized = await getFinalizedSignatureStatus(result.signature);
    if (finalized.state === 'failed') {
      return NextResponse.json({ error: 'The finalized Solana transaction failed.', status: finalized.state, signature: result.signature, transactionError: finalized.error }, { status: 502 });
    }
    if (finalized.state !== 'finalized') {
      return NextResponse.json({ error: 'Swap submitted but is not finalized yet.', status: finalized.state, signature: result.signature, reconciliationRequired: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
    }
    return NextResponse.json({ status: result.status, signature: result.signature, finalized: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Jupiter could not submit this swap.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
