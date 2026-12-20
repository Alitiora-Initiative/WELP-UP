import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import {
  inspectMainnetDbcFeeClaimTransaction,
} from '@/lib/server/mainnet-dbc-fee-claim-policy';
import {
  validateMainnetDbcTradeRpcRequest,
} from '@/lib/server/mainnet-dbc-trade-rpc-policy';
import {
  isHeliusCredentialConfigured,
  launchpadRpc,
  LaunchpadRpcError,
} from '@/lib/server/launchpad-rpc';
import { ACTIVE_CLUSTER, MAINNET_DBC_FEE_CLAIMS_ENABLED } from '@/src/config/launchpad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REQUEST_BODY_BYTES = 32_768;
const REQUEST_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 90;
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
  return NextResponse.json({ jsonrpc: '2.0', id, error: { code, message } }, { status, headers });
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

function checkRateLimit(request: NextRequest): { allowed: boolean; retryAfterSeconds?: number } {
  const forwardedFor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const clientKey = forwardedFor || request.headers.get('x-real-ip') || 'unknown';
  const now = Date.now();
  if (requestWindows.size > 2_000) {
    for (const [key, entry] of requestWindows) {
      if (now - entry.startedAt >= REQUEST_WINDOW_MS) requestWindows.delete(key);
    }
  }
  const current = requestWindows.get(clientKey);
  if (!current || now - current.startedAt >= REQUEST_WINDOW_MS) {
    requestWindows.set(clientKey, { startedAt: now, count: 1 });
    return { allowed: true };
  }
  current.count += 1;
  return current.count <= MAX_REQUESTS_PER_WINDOW
    ? { allowed: true }
    : { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((REQUEST_WINDOW_MS - (now - current.startedAt)) / 1_000)) };
}

async function readBoundedBody(request: NextRequest): Promise<string | null> {
  const declaredLength = request.headers.get('content-length');
  if (
    declaredLength !== null
    && (!/^\d+$/.test(declaredLength)
      || !Number.isSafeInteger(Number(declaredLength))
      || Number(declaredLength) > MAX_REQUEST_BODY_BYTES)
  ) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Buffer[] = [];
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
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks).toString('utf8');
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function safeClaimError(error: unknown): { status: number; message: string } {
  const rpcError = error instanceof LaunchpadRpcError ? error : null;
  const status = rpcError?.status ?? 503;
  const raw = error instanceof Error
    ? error.message
    : 'WELP could not verify the live Mainnet fee-claim transaction.';
  const message = raw
    .replace(/(api-key=)[^&\\s"']+/gi, '$1[redacted]')
    .replace(/(Authorization:\\s*Bearer\\s+)[^\\s"']+/gi, '$1[redacted]')
    .slice(0, 700);
  return { status, message };
}


function validCommitment(value: unknown): boolean {
  return value === undefined || value === 'confirmed';
}

function validateClaimOptions(method: string, params: unknown[]): string | null {
  if (params.length !== 2 || !isObject(params[1])) {
    return 'A WELP fee-claim transaction and reviewed options are required.';
  }
  const options = params[1];
  if (options.encoding !== 'base64' || !validCommitment(method === 'sendTransaction'
    ? options.preflightCommitment
    : options.commitment)) {
    return 'Fee-claim RPC requests must use base64 encoding and confirmed commitment.';
  }
  if (method === 'simulateTransaction') {
    if (
      Object.keys(options).some((key) => !['encoding', 'commitment', 'sigVerify', 'replaceRecentBlockhash', 'minContextSlot', 'accounts'].includes(key))
      || (options.sigVerify !== undefined && options.sigVerify !== false)
      || (options.replaceRecentBlockhash !== undefined && options.replaceRecentBlockhash !== false)
    ) return 'Only unsigned, non-signature-verifying fee-claim simulations are supported.';
    if (options.accounts !== undefined) {
      if (
        !isObject(options.accounts)
        || options.accounts.encoding !== 'base64'
        || !Array.isArray(options.accounts.addresses)
        || options.accounts.addresses.length < 1
        || options.accounts.addresses.length > 100
        || options.accounts.addresses.some((address) => typeof address !== 'string')
      ) return 'Simulation post-state reads must request 1–100 base64 account addresses.';
    }
    return null;
  }
  if (
    Object.keys(options).some((key) => !['encoding', 'skipPreflight', 'preflightCommitment', 'maxRetries', 'minContextSlot'].includes(key))
    || options.skipPreflight === true
    || options.skipPreflight === undefined
    || (options.maxRetries !== undefined && (
      !Number.isSafeInteger(options.maxRetries)
      || Number(options.maxRetries) < 0
      || Number(options.maxRetries) > 3
    ))
    || (options.minContextSlot !== undefined && (!Number.isSafeInteger(options.minContextSlot) || Number(options.minContextSlot) < 0))
  ) return 'Claim broadcast must use confirmed preflight, skipPreflight=false and at most three RPC retries.';
  return null;
}

export async function POST(request: NextRequest) {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    return jsonRpcError(null, -32000, 'The WELP fee-claim RPC proxy is enabled only for Solana Mainnet.', 503);
  }
  if (!isSameOrigin(request)) {
    return jsonRpcError(null, -32001, 'This RPC endpoint accepts same-origin WELP fee-claim requests only.', 403);
  }
  if (!isHeliusCredentialConfigured()) {
    return jsonRpcError(null, -32000, 'The private WELP Mainnet RPC is not configured. No public RPC fallback is used for fee claims.', 503);
  }
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return jsonRpcError(null, -32600, 'Content-Type must be application/json.', 415);
  }
  const rate = checkRateLimit(request);
  if (!rate.allowed) {
    return jsonRpcError(null, -32005, 'Too many WELP fee-claim RPC requests. Wait before retrying.', 429, rate.retryAfterSeconds);
  }

  let rawBody: string | null;
  try {
    rawBody = await readBoundedBody(request);
  } catch {
    return jsonRpcError(null, -32700, 'The fee-claim RPC request body could not be read.', 400);
  }
  if (rawBody === null) {
    return jsonRpcError(null, -32600, 'The fee-claim RPC body is missing, too large or has an invalid Content-Length header.', 413);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody) as unknown;
  } catch {
    return jsonRpcError(null, -32700, 'Invalid JSON-RPC request body.', 400);
  }
  if (!isObject(parsedBody) || Array.isArray(parsedBody)) {
    return jsonRpcError(null, -32600, 'A single JSON-RPC request object is required; batches are not accepted.', 400);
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
  if (body.jsonrpc !== '2.0' || id === null || typeof body.method !== 'string' || !Array.isArray(body.params)) {
    return jsonRpcError(id, -32600, 'A valid single-request JSON-RPC 2.0 body is required.', 400);
  }

  if (body.method === 'simulateTransaction' || body.method === 'sendTransaction') {
    if (!MAINNET_DBC_FEE_CLAIMS_ENABLED) {
      return jsonRpcError(id, -32001, 'Mainnet DBC fee claims remain locked until the dedicated release gate is approved. No claim was simulated or relayed.', 403);
    }
    const optionsError = validateClaimOptions(body.method, body.params);
    if (optionsError) return jsonRpcError(id, -32601, optionsError, 403);
    let inspected: Awaited<ReturnType<typeof inspectMainnetDbcFeeClaimTransaction>>;
    try {
      inspected = await inspectMainnetDbcFeeClaimTransaction(body.method, body.params);
    } catch (error) {
      const failure = safeClaimError(error);
      return jsonRpcError(id, -32000, failure.message, failure.status);
    }
    if (!inspected.ok) return jsonRpcError(id, -32001, inspected.error, 403);
  } else {
    const validationError = validateMainnetDbcTradeRpcRequest(body.method, body.params);
    if (validationError) return jsonRpcError(id, -32601, validationError, 403);
  }

  try {
    const result = await launchpadRpc<unknown>(body.method, body.params, 20_000);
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
      error instanceof Error ? error.message : 'The private WELP Mainnet fee-claim RPC request failed.',
      status,
      retryAfterSeconds,
    );
  }
}
