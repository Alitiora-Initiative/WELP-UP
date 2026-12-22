import { Buffer } from 'node:buffer';
import { NextRequest, NextResponse } from 'next/server';
import {
  inspectMainnetDbcTradeTransaction,
  validateMainnetDbcTradeAgainstVerifiedPool,
  validateMainnetDbcTradeRpcRequest,
  type MainnetDbcTradeIntent,
  type VerifiedMainnetDbcPool,
} from '@/lib/server/mainnet-dbc-trade-rpc-policy';
import {
  decodeMeteoraPoolTelemetry,
  METEORA_DBC_PROGRAM_ID,
} from '@/lib/meteora-dbc';
import {
  discoverWelpLaunchpadConfigState,
  type LaunchpadConfigSnapshot,
} from '@/lib/server/launchpad-config';
import {
  isHeliusCredentialConfigured,
  launchpadRpc,
  LaunchpadRpcError,
} from '@/lib/server/launchpad-rpc';
import { ACTIVE_CLUSTER, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_REQUEST_BODY_BYTES = 32_768;
const REQUEST_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 180;

type JsonRpcRequest = {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
};

type RpcAccountInfo = {
  owner: string;
  executable: boolean;
  data: [string, string];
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
    : {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil((REQUEST_WINDOW_MS - (now - current.startedAt)) / 1_000)),
      };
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

function getVerifiedConfig(
  snapshots: LaunchpadConfigSnapshot[],
  address: string,
): Extract<LaunchpadConfigSnapshot, { ok: true }> | null {
  return snapshots.find(
    (snapshot): snapshot is Extract<LaunchpadConfigSnapshot, { ok: true }> =>
      snapshot.ok && snapshot.address === address,
  ) ?? null;
}

async function verifyTradePool(intent: MainnetDbcTradeIntent) {
  const discovery = await discoverWelpLaunchpadConfigState();
  if (!discovery.discoveryComplete) return { ok: false as const, error: 'PoolConfig discovery is incomplete because an RPC read or pagination step failed. No quote or transaction was relayed.' };
  const snapshots = discovery.snapshots;
  const snapshot = getVerifiedConfig(snapshots, intent.configAddress);
  if (!snapshot) {
    return {
      ok: false as const,
      error: 'The requested DBC PoolConfig is not present in the verified WELP launch directory. No quote or transaction was relayed.',
    };
  }

  const response = await launchpadRpc<{ value: RpcAccountInfo | null }>('getAccountInfo', [
    intent.poolAddress,
    { commitment: 'confirmed', encoding: 'base64' },
  ], 12_000);
  const account = response.value;
  if (!account || account.executable || account.owner !== METEORA_DBC_PROGRAM_ID) {
    return {
      ok: false as const,
      error: 'The selected pool account is missing or is not owned by the Meteora DBC program.',
    };
  }

  const [encodedData, encoding] = account.data;
  if (encoding !== 'base64' || typeof encodedData !== 'string') {
    return {
      ok: false as const,
      error: 'The selected Meteora pool account did not return canonical base64 account data.',
    };
  }

  const decoded = decodeMeteoraPoolTelemetry(
    intent.poolAddress,
    account.owner,
    new Uint8Array(Buffer.from(encodedData, 'base64')),
    snapshot.address,
    snapshot.config.migrationQuoteThresholdRaw,
    snapshot.config.tokenDecimals,
  );
  if (!decoded) {
    return {
      ok: false as const,
      error: 'The selected account failed Meteora DBC pool layout or PoolConfig verification.',
    };
  }

  const pool: VerifiedMainnetDbcPool = {
    poolAddress: decoded.poolAddress,
    configAddress: decoded.configAddress,
    baseMint: decoded.baseMint,
    baseVault: decoded.baseVault,
    quoteVault: decoded.quoteVault,
    poolKind: decoded.poolKind,
    poolType: decoded.poolType,
    migrated: decoded.migrated,
    hasSwap: decoded.hasSwap,
    creator: decoded.creator,
    expectedCreator: snapshot.config.leftoverReceiver,
    quoteMint: snapshot.config.quoteMint,
    partnerFeeClaimer: snapshot.config.feeClaimer,
    expectedPartnerFeeClaimer: PARTNER_FEE_CLAIMER,
  };
  const mismatch = validateMainnetDbcTradeAgainstVerifiedPool(intent, pool);
  return mismatch
    ? { ok: false as const, error: mismatch }
    : { ok: true as const };
}

export async function POST(request: NextRequest) {
  if (ACTIVE_CLUSTER !== 'mainnet-beta') {
    return jsonRpcError(null, -32000, 'The WELP trade RPC proxy is enabled only for Solana Mainnet.', 503);
  }
  if (!isSameOrigin(request)) {
    return jsonRpcError(null, -32001, 'This RPC endpoint accepts same-origin WELP trade requests only.', 403);
  }
  if (!isHeliusCredentialConfigured()) {
    return jsonRpcError(null, -32000, 'The private WELP Mainnet RPC is not configured. No public RPC fallback is used for trade execution.', 503);
  }
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    return jsonRpcError(null, -32600, 'Content-Type must be application/json.', 415);
  }

  const rate = checkRateLimit(request);
  if (!rate.allowed) {
    return jsonRpcError(null, -32005, 'Too many WELP trade RPC requests. Wait before retrying.', 429, rate.retryAfterSeconds);
  }

  let rawBody: string | null;
  try {
    rawBody = await readBoundedBody(request);
  } catch {
    return jsonRpcError(null, -32700, 'The trade RPC request body could not be read.', 400);
  }
  if (rawBody === null) {
    return jsonRpcError(null, -32600, 'The trade RPC body is missing, too large or has an invalid Content-Length header.', 413);
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawBody) as unknown;
  } catch {
    return jsonRpcError(null, -32700, 'Invalid JSON-RPC request body.', 400);
  }
  if (typeof parsedBody !== 'object' || parsedBody === null || Array.isArray(parsedBody)) {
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
    return jsonRpcError(id, -32600, 'A valid single JSON-RPC 2.0 request is required.', 400);
  }

  const validationError = validateMainnetDbcTradeRpcRequest(body.method, body.params);
  if (validationError) {
    return jsonRpcError(id, -32601, validationError, 403);
  }

  if (body.method === 'simulateTransaction' || body.method === 'sendTransaction') {
    const inspected = inspectMainnetDbcTradeTransaction(body.method, body.params);
    if (!inspected.ok) {
      return jsonRpcError(id, -32001, inspected.error, 403);
    }
    try {
      const verified = await verifyTradePool(inspected.intent);
      if (!verified.ok) {
        return jsonRpcError(id, -32001, verified.error, 403);
      }
    } catch (error) {
      const rpcError = error instanceof LaunchpadRpcError ? error : null;
      const status = rpcError?.status ?? 503;
      const retryAfterSeconds = rpcError?.retryAfterMs === null || rpcError?.retryAfterMs === undefined
        ? undefined
        : Math.max(1, Math.ceil(rpcError.retryAfterMs / 1_000));
      return jsonRpcError(
        id,
        status === 429 ? -32005 : -32000,
        error instanceof Error ? error.message : 'WELP could not verify the live Mainnet DBC pool.',
        status,
        retryAfterSeconds,
      );
    }
  }

  try {
    // launchpadRpc never retries sendTransaction; it only retries safe reads.
    // Wallet signature verification and live WELP pool validation happened
    // before a signed swap can reach this broadcast step.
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
      error instanceof Error ? error.message : 'The private WELP Mainnet RPC request failed.',
      status,
      retryAfterSeconds,
    );
  }
}
