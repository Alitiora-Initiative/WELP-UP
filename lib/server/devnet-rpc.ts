import 'server-only';

import { getRpcUrl } from '@/src/config/launchpad';

type JsonRpcError = { code?: number; message?: string };
type JsonRpcPayload<T> = { result?: T; error?: JsonRpcError };

export class DevnetRpcError extends Error {
  constructor(
    message: string,
    readonly status = 503,
    readonly retryable = status === 429 || status >= 500,
  ) {
    super(message);
    this.name = 'DevnetRpcError';
  }
}

let requestId = 0;

const SUCCESS_CACHE_TTL_MS: Record<string, number> = {
  getAccountInfo: 3_000,
  getProgramAccounts: 5_000,
  getSignaturesForAddress: 8_000,
  getTransaction: 5 * 60_000,
};
const MAX_CACHE_ENTRIES = 256;
const resultCache = new Map<string, { expiresAt: number; value: unknown }>();
const inFlight = new Map<string, Promise<unknown>>();

function validateDevnetEndpoint(value: string): string {
  let endpoint: URL;
  try {
    endpoint = new URL(value);
  } catch {
    throw new DevnetRpcError('The configured Solana Devnet RPC endpoint is invalid.', 503);
  }
  const host = endpoint.hostname.toLowerCase();
  if (endpoint.protocol !== 'https:' || !['devnet.helius-rpc.com', 'api.devnet.solana.com'].includes(host)) {
    throw new DevnetRpcError('Devnet data requests must use the official Solana Devnet RPC or Helius Devnet RPC.', 503);
  }
  return endpoint.toString();
}

function devnetEndpoints(): string[] {
  const primary = validateDevnetEndpoint(getRpcUrl('devnet'));
  const fallback = 'https://api.devnet.solana.com';
  const host = new URL(primary).hostname.toLowerCase();
  return host === 'devnet.helius-rpc.com' ? [primary, fallback] : [primary];
}

function isTransientRpcError(error: JsonRpcError): boolean {
  const code = Number(error.code);
  const message = String(error.message ?? '');
  return [-32603, -32000, -32005, -32004, -32002].includes(code)
    || /imax|backend|capacity|temporar|timeout|rate.?limit|too many requests|overload|internal server error|unavailable/i.test(message);
}

async function requestFromEndpoint<T>(
  endpoint: string,
  method: string,
  params: unknown[],
  timeoutMs: number,
): Promise<T> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => {
    throw new DevnetRpcError('Solana Devnet RPC timed out or could not be reached.', 503, true);
  });

  if (response.status === 429) {
    throw new DevnetRpcError('Solana Devnet RPC is rate-limited; retry shortly.', 429, true);
  }
  if (!response.ok) {
    const retryable = response.status >= 500;
    throw new DevnetRpcError(
      retryable
        ? 'Solana Devnet RPC provider is temporarily unavailable.'
        : 'Solana Devnet RPC rejected the read request (HTTP ' + response.status + ').',
      retryable ? 503 : response.status,
      retryable,
    );
  }

  let payload: JsonRpcPayload<T>;
  try {
    payload = await response.json() as JsonRpcPayload<T>;
  } catch {
    throw new DevnetRpcError('Solana Devnet RPC returned an invalid response.', 502, true);
  }
  if (payload.error) {
    const retryable = isTransientRpcError(payload.error);
    const code = Number.isFinite(Number(payload.error.code)) ? ' (' + payload.error.code + ')' : '';
    throw new DevnetRpcError(
      retryable
        ? 'Solana Devnet RPC provider is temporarily overloaded' + code + '.'
        : 'Solana Devnet RPC rejected the read request' + code + '.',
      retryable ? 503 : 502,
      retryable,
    );
  }
  if (!('result' in payload)) {
    throw new DevnetRpcError('Solana Devnet RPC response did not contain a result.', 502, true);
  }
  return payload.result as T;
}

function cacheKey(method: string, params: unknown[]): string {
  return method + ':' + JSON.stringify(params);
}

function readCached<T>(key: string): T | undefined {
  const entry = resultCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    resultCache.delete(key);
    return undefined;
  }
  return entry.value as T;
}

function writeCache(key: string, value: unknown, ttlMs: number) {
  if (ttlMs <= 0) return;
  if (resultCache.size >= MAX_CACHE_ENTRIES) {
    const firstKey = resultCache.keys().next().value;
    if (firstKey) resultCache.delete(firstKey);
  }
  resultCache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

/** Read-only RPC boundary pinned to Solana Devnet, independent of ACTIVE_CLUSTER. */
export async function devnetRpc<T>(
  method: string,
  params: unknown[] = [],
  timeoutMs = 12_000,
): Promise<T> {
  if (!method.startsWith('get') && !['minimumLedgerSlot', 'getGenesisHash'].includes(method)) {
    throw new DevnetRpcError('The Devnet market-data service permits read-only RPC methods only.', 403, false);
  }

  const key = cacheKey(method, params);
  const cached = readCached<T>(key);
  if (cached !== undefined) return cached;

  const existing = inFlight.get(key);
  if (existing) return existing as Promise<T>;

  const request = (async () => {
    const endpoints = devnetEndpoints();
    let lastError: unknown = null;
    // One request to the configured Devnet provider, then one bounded
    // fallback to the official public Devnet RPC for transient backend errors.
    for (let index = 0; index < endpoints.length; index += 1) {
      try {
        const result = await requestFromEndpoint<T>(
          endpoints[index],
          method,
          params,
          Math.min(Math.max(timeoutMs, 1_000), 8_000),
        );
        writeCache(key, result, SUCCESS_CACHE_TTL_MS[method] ?? 0);
        return result;
      } catch (error) {
        lastError = error;
        if (!(error instanceof DevnetRpcError) || !error.retryable) throw error;
        if (index === endpoints.length - 1) break;
      }
    }

    const detail = lastError instanceof DevnetRpcError ? lastError.message : '';
    throw new DevnetRpcError(
      detail
        ? detail + ' WELP kept the request on Solana Devnet and did not substitute Mainnet data.'
        : 'Solana Devnet RPC is temporarily unavailable. WELP did not substitute Mainnet data.',
      503,
      true,
    );
  })();

  inFlight.set(key, request);
  try {
    return await request;
  } finally {
    inFlight.delete(key);
  }
}
