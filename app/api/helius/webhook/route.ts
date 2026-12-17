import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_WEBHOOK_BODY_BYTES = 3_500_000;

function matchesAuthorization(received: string | null, expected: string): boolean {
  if (!received) return false;
  const receivedBytes = Buffer.from(received, 'utf8');
  const expectedBytes = Buffer.from(expected, 'utf8');
  return receivedBytes.length === expectedBytes.length
    && timingSafeEqual(receivedBytes, expectedBytes);
}

export async function POST(request: Request) {
  const expected = process.env.HELIUS_WEBHOOK_AUTH_TOKEN?.trim();
  if (!expected) {
    return NextResponse.json(
      { error: 'Helius webhook receiver is not configured.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (!matchesAuthorization(request.headers.get('authorization'), expected)) {
    // Helius does not retry 403 responses. This prevents an unauthenticated
    // caller from causing repeated webhook deliveries or cache invalidations.
    return NextResponse.json(
      { error: 'Forbidden' },
      { status: 403, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Webhook payload is too large.' },
      { status: 413, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: 'Could not read webhook payload.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (Buffer.byteLength(rawBody, 'utf8') > MAX_WEBHOOK_BODY_BYTES) {
    return NextResponse.json(
      { error: 'Webhook payload is too large.' },
      { status: 413, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: 'Webhook payload must be valid JSON.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Helius sends transaction batches as arrays. Accept one object as well so
  // Dashboard test deliveries and future payload wrappers remain compatible.
  const events = Array.isArray(payload) ? payload : [payload];
  if (!events.every((event) => event !== null && typeof event === 'object')) {
    return NextResponse.json(
      { error: 'Webhook payload must contain transaction objects.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // The webhook is only a cache-invalidation signal. Solana RPC remains the
  // source of truth; duplicate Helius deliveries are safe and idempotent.
  revalidatePath('/api/pools');

  return NextResponse.json(
    { received: true, poolFeedInvalidated: true, eventCount: events.length },
    { status: 200, headers: { 'Cache-Control': 'no-store' } },
  );
}
