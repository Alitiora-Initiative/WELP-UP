import 'server-only';

import { ACTIVE_CLUSTER, getRpcUrl } from '@/src/config/launchpad';
import { defaultRpcRetryDelayMs, isRetryableRpcErrorCode, parseRetryAfterMs } from '@/lib/server/rpc-retry';

export class LaunchpadRpcError extends Error {
  readonly status: number;
  readonly retryAfterMs: number | null;

  constructor(message: string, status = 503, retryAfterMs: number | null = null) {
    super(message);
    this.name = 'LaunchpadRpcError';
    this.status = status;
    this.retryAfterMs = retryAfterMs;
  }
}

let requestId = 0;
const endpointRateLimitUntil = new Map<string, number>();
const MAX_RPC_ATTEMPTS = 3;
const MAX_INLINE_RETRY_AFTER_MS = 1_200;

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function launchpadRpcEndpoint(): string {
  let endpoint: URL;
  try {
    endpoint = new URL(getRpcUrl());
  } catch (error) {
    throw new LaunchpadRpcError(
      error instanceof Error ? error.message : 'Solana RPC is not configured for the selected cluster.',
      503,
    );
  }
  if (endpoint.protocol !== 'https:') {
    throw new LaunchpadRpcError('The configured Solana RPC endpoint must use HTTPS.', 503);
  }
  if (ACTIVE_CLUSTER === 'mainnet-beta') {
    const isMainnetHelius = endpoint.hostname.toLowerCase() === 'mainnet.helius-rpc.com';
    const isOfficialPublicRpc = endpoint.hostname.toLowerCase() === 'api.mainnet-beta.solana.com';
    if (!isMainnetHelius && !isOfficialPublicRpc) {
      throw new LaunchpadRpcError('Mainnet RPC must use mainnet.helius-rpc.com or the official Solana public Mainnet endpoint.', 503);
    }
  }
  return endpoint.toString();
}

export function isHeliusCredentialConfigured(): boolean {
  if (process.env.HELIUS_API_KEY?.trim()) return true;
  const configuredEndpoint = process.env.HELIUS_RPC_URL?.trim();
  if (!configuredEndpoint) return false;
  try {
    const endpoint = new URL(configuredEndpoint);
    if (endpoint.protocol !== 'https:') return false;
    return ACTIVE_CLUSTER === 'mainnet-beta'
      ? endpoint.hostname.toLowerCase() === 'mainnet.helius-rpc.com'
      : endpoint.hostname.toLowerCase() === 'devnet.helius-rpc.com';
  } catch {
    return false;
  }
}

export function isLaunchpadRpcConfigured(): boolean {
  // Both clusters have an official public RPC fallback. Helius remains an
  // optional capacity upgrade for production telemetry, not a requirement.
  try {
    return new URL(getRpcUrl()).protocol === 'https:';
  } catch {
    return false;
  }
}

export async function launchpadRpc<T>(
  method: string,
  params: unknown[] = [],
  timeoutMs = 12_000,
): Promise<T> {
  const endpoint = launchpadRpcEndpoint();
  const id = ++requestId;
  const retryableMethod = !['sendTransaction', 'sendRawTransaction', 'requestAirdrop'].includes(method);
  const cooldownUntil = endpointRateLimitUntil.get(endpoint) ?? 0;
  if (cooldownUntil > Date.now()) {
    const retryAfterMs = cooldownUntil - Date.now();
    throw new LaunchpadRpcError(
      'Solana RPC is rate-limited. Wait ' + Math.max(1, Math.ceil(retryAfterMs / 1_000)) + ' second(s), then retry.',
      429,
      retryAfterMs,
    );
  }

  for (let attempt = 0; attempt < MAX_RPC_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
        cache: 'no-store',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      if (retryableMethod && attempt < MAX_RPC_ATTEMPTS - 1) {
        await sleep(defaultRpcRetryDelayMs(attempt));
        continue;
      }
      throw new LaunchpadRpcError('The configured Solana RPC endpoint could not be reached. Check its URL and network status.', 503);
    }

    if (response.status === 429) {
      const retryAfterMs = Math.max(
        250,
        parseRetryAfterMs(response.headers.get('Retry-After')) ?? defaultRpcRetryDelayMs(attempt),
      );
      endpointRateLimitUntil.set(endpoint, Date.now() + retryAfterMs);
      if (retryableMethod && attempt < MAX_RPC_ATTEMPTS - 1 && retryAfterMs <= MAX_INLINE_RETRY_AFTER_MS) {
        await sleep(retryAfterMs);
        continue;
      }
      throw new LaunchpadRpcError(
        'Solana RPC rate limit reached (HTTP 429). Wait ' + Math.max(1, Math.ceil(retryAfterMs / 1_000)) + ' second(s), then retry.',
        429,
        retryAfterMs,
      );
    }

    if ([502, 503, 504].includes(response.status) && retryableMethod && attempt < MAX_RPC_ATTEMPTS - 1) {
      await sleep(defaultRpcRetryDelayMs(attempt));
      continue;
    }

    if (!response.ok) {
      throw new LaunchpadRpcError(
        'The configured Solana RPC endpoint returned HTTP ' + response.status + '.',
        response.status >= 500 ? 503 : response.status,
      );
    }

    let payload: { result?: T; error?: { code?: number; message?: string } };
    try {
      payload = await response.json() as typeof payload;
    } catch {
      throw new LaunchpadRpcError('The configured Solana RPC endpoint returned an invalid JSON-RPC response.', 502);
    }

    if (payload.error) {
      // Helius can briefly lack the block data for a recent slot while its
      // Mainnet RPC backends converge. Retry this read-only response a small,
      // bounded number of times. Transaction submission methods are excluded
      // by retryableMethod above and are never automatically replayed.
      if (retryableMethod && isRetryableRpcErrorCode(payload.error.code) && attempt < MAX_RPC_ATTEMPTS - 1) {
        await sleep(defaultRpcRetryDelayMs(attempt));
        continue;
      }
      throw new LaunchpadRpcError(
        payload.error.message
          ? ('Solana RPC error ' + (payload.error.code ?? '') + ': ' + payload.error.message).trim()
          : 'Solana RPC request failed.',
        502,
      );
    }

    if (!('result' in payload)) {
      throw new LaunchpadRpcError('Solana RPC response did not contain a result.', 502);
    }

    if ((endpointRateLimitUntil.get(endpoint) ?? 0) <= Date.now()) {
      endpointRateLimitUntil.delete(endpoint);
    }
    return payload.result as T;
  }

  throw new LaunchpadRpcError('The Solana RPC request could not be completed after retries.', 503);
}
