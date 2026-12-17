import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import { launchpadRpc, LaunchpadRpcError, isHeliusCredentialConfigured } from '@/lib/server/launchpad-rpc';
import { validateCreatorLaunchRpcRequest } from '@/lib/server/creator-launch-rpc-policy';
import {
  ACTIVE_CLUSTER,
  METEORA_DBC_PROGRAM_ID,
  PARTNER_FEE_CLAIMER,
} from '@/src/config/launchpad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REQUEST_BODY_BYTES = 24_576;
const REQUEST_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 120;

type JsonRpcRequest = {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
};

type RateLimitEntry = { startedAt: number; count: number };
const requestWindows = new Map<string, RateLimitEntry>();

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  status: number,
  retryAfterSeconds?: number,
) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (retryAfterSeconds !== undefined) headers.set('Retry-After', String(retryAfterSeconds));
  return NextResponse.json(
    { jsonrpc: '2.0', id, error: { code, message } },
    { status, headers },
  );
}

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

async function readBoundedJsonBody(request: NextRequest): Promise<string | null> {
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null) {
    if (!/^\d+$/.test(contentLength) || Number(contentLength) > MAX_REQUEST_BODY_BYTES) {
      return null;
    }
  }
  if (!request.body) return '';

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BODY_BYTES) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    await reader.cancel().catch(() => undefined);
    return null;
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))).toString('utf8');
}

function checkRateLimit(request: NextRequest): boolean {
  const clientKey = request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown';
  const now = Date.now();
  const current = requestWindows.get(clientKey);
  if (!current || now - current.startedAt >= REQUEST_WINDOW_MS) {
    requestWindows.set(clientKey, { startedAt: now, count: 1 });
  } else {
    current.count += 1;
    if (current.count > MAX_REQUESTS_PER_WINDOW) return false;
  }

  if (requestWindows.size > 1_000) {
    for (const [key, entry] of requestWindows) {
      if (now - entry.startedAt >= REQUEST_WINDOW_MS * 2) requestWindows.delete(key);
    }
  }
  return true;
}

/**
 * Helius-backed RPC for the creator launch preparation/read-back path.
 * This endpoint intentionally has no transaction-broadcast methods. The
 * connected wallet still signs, and wallet submission or the existing
 * public-RPC signTransaction fallback remains a separate operation.
 */
export async function POST(request: NextRequest) {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    return jsonRpcError(null, -32000, 'The creator-launch RPC proxy is disabled outside Solana Mainnet.', 503);
  }
  if (!isHeliusCredentialConfigured()) {
    return jsonRpcError(null, -32000, 'The server-side Helius Mainnet RPC credential is not configured. Creator launch preparation is unavailable.', 503);
  }
  if (!isSameOrigin(request)) {
    return jsonRpcError(null, -32001, 'This RPC endpoint accepts same-origin WELP creator-launch requests only.', 403);
  }
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return jsonRpcError(null, -32600, 'Content-Type must be application/json.', 415);
  }
  if (!checkRateLimit(request)) {
    return jsonRpcError(null, -32005, 'Too many WELP creator-launch RPC requests. Wait one minute and retry.', 429, 60);
  }

  const rawBody = await readBoundedJsonBody(request);
  if (rawBody === null) {
    return jsonRpcError(null, -32600, 'RPC request body is too large or could not be read safely.', 413);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody) as unknown;
  } catch {
    return jsonRpcError(null, -32700, 'Invalid JSON-RPC request body.', 400);
  }

  if (
    typeof parsedBody !== 'object'
    || parsedBody === null
    || Array.isArray(parsedBody)
  ) {
    return jsonRpcError(null, -32600, 'A single JSON-RPC request object is required.', 400);
  }
  const body = parsedBody as JsonRpcRequest;
  if (Object.keys(parsedBody).some((key) => !['jsonrpc', 'id', 'method', 'params'].includes(key))) {
    return jsonRpcError(null, -32600, 'The JSON-RPC request contains an unsupported top-level field.', 400);
  }

  const id = typeof body.id === 'string' && body.id.length <= 128
    ? body.id
    : typeof body.id === 'number' && Number.isSafeInteger(body.id)
      ? body.id
      : null;
  if (
    body.jsonrpc !== '2.0'
    || id === null
    || typeof body.method !== 'string'
    || (body.params !== undefined && !Array.isArray(body.params))
  ) {
    return jsonRpcError(id, -32600, 'A valid single-request JSON-RPC 2.0 body is required.', 400);
  }

  const params = (body.params ?? []) as unknown[];
  const validationError = validateCreatorLaunchRpcRequest(
    body.method,
    params,
    PARTNER_FEE_CLAIMER,
    METEORA_DBC_PROGRAM_ID,
  );
  if (validationError) {
    return jsonRpcError(id, -32001, validationError, 403);
  }

  try {
    const result = await launchpadRpc<unknown>(body.method, params, 20_000);
    return NextResponse.json(
      { jsonrpc: '2.0', id, result },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const rpcError = error instanceof LaunchpadRpcError ? error : null;
    const status = rpcError?.status ?? 503;
    const retryAfterSeconds = rpcError?.retryAfterMs === null || rpcError?.retryAfterMs === undefined
      ? undefined
      : Math.max(1, Math.ceil(rpcError.retryAfterMs / 1_000));
    return jsonRpcError(
      id,
      status === 429 ? -32005 : -32000,
      error instanceof Error ? error.message : 'The configured Mainnet Helius RPC request failed.',
      status,
      retryAfterSeconds,
    );
  }
}
