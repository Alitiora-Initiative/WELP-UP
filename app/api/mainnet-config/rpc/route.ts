import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import { launchpadRpc, LaunchpadRpcError } from '@/lib/server/launchpad-rpc';
import {
  normalizeValidatedMainnetConfigRpcParams,
  validateMainnetConfigRpcRequest,
} from '@/lib/server/mainnet-config-rpc-policy';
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

// This is deliberately a small read allowlist for the partner-only config
// initializer. The write surface remains simulate/send of one exact create_config2.
const ALLOWED_RPC_METHODS = new Set([
  'getGenesisHash',
  'getProgramAccounts',
  'getAccountInfo',
  'getMultipleAccounts',
  'getLatestBlockhash',
  'getSlot',
  'getEpochInfo',
  'getBlockTime',
  'getVersion',
  'simulateTransaction',
  'getMinimumBalanceForRentExemption',
  'getFeeForMessage',
  'getBalance',
  'getBlockHeight',
  'getSignatureStatuses',
  'getTransaction',
  'sendTransaction',
]);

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

function checkRateLimit(request: NextRequest): boolean {
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const clientKey = forwardedFor || request.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  const current = requestWindows.get(clientKey);
  if (!current || now - current.startedAt >= REQUEST_WINDOW_MS) {
    requestWindows.set(clientKey, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= MAX_REQUESTS_PER_WINDOW;
}

export async function POST(request: NextRequest) {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    return jsonRpcError(null, -32000, 'The Mainnet config RPC proxy is disabled outside Solana Mainnet.', 503);
  }
  if (!isSameOrigin(request)) {
    return jsonRpcError(null, -32001, 'This RPC endpoint accepts same-origin WELP Admin requests only.', 403);
  }
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return jsonRpcError(null, -32600, 'Content-Type must be application/json.', 415);
  }
  if (!checkRateLimit(request)) {
    return jsonRpcError(null, -32005, 'Too many WELP Admin RPC requests. Wait one minute and retry.', 429, 60);
  }

  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BODY_BYTES) {
    return jsonRpcError(null, -32600, 'RPC request body is too large.', 413);
  }

  let body: JsonRpcRequest;
  try {
    body = JSON.parse(rawBody) as JsonRpcRequest;
  } catch {
    return jsonRpcError(null, -32700, 'Invalid JSON-RPC request body.', 400);
  }

  const id = typeof body.id === 'string' || typeof body.id === 'number' ? body.id : null;
  if (body.jsonrpc !== '2.0' || id === null || typeof body.method !== 'string' || !Array.isArray(body.params ?? [])) {
    return jsonRpcError(id, -32600, 'A valid JSON-RPC 2.0 request is required.', 400);
  }
  if (!ALLOWED_RPC_METHODS.has(body.method)) {
    return jsonRpcError(
      id,
      -32601,
      'RPC method "' + body.method + '" is not enabled by the WELP Admin proxy. No transaction was submitted.',
      403,
    );
  }

  const params = (body.params ?? []) as unknown[];
  const validationError = validateMainnetConfigRpcRequest(
    body.method,
    params,
    PARTNER_FEE_CLAIMER,
    METEORA_DBC_PROGRAM_ID,
  );
  if (validationError) return jsonRpcError(id, -32001, validationError, 403);

  // Wallet Standard does not expose JSON-RPC's encoding option. The strict
  // validator checks the signed transaction and safe preflight/retry options;
  // then the relay pins base64 for the upstream Solana RPC.
  const upstreamParams = normalizeValidatedMainnetConfigRpcParams(body.method, params);

  try {
    const result = await launchpadRpc<unknown>(body.method, upstreamParams, 20_000);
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
      error instanceof Error ? error.message : 'The configured Mainnet RPC request failed.',
      status,
      retryAfterSeconds,
    );
  }
}
