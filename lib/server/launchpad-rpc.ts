import 'server-only';

import { ACTIVE_CLUSTER, getRpcUrl } from '@/src/config/launchpad';

export class LaunchpadRpcError extends Error {
  readonly status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = 'LaunchpadRpcError';
    this.status = status;
  }
}

let requestId = 0;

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
    const isHelius = /(^|\.)helius-rpc\.com$/i.test(endpoint.hostname);
    const isOfficialPublicRpc = endpoint.hostname.toLowerCase() === 'api.mainnet-beta.solana.com';
    if (!isHelius && !isOfficialPublicRpc) {
      throw new LaunchpadRpcError('Mainnet RPC must use Helius or the official Solana public Mainnet endpoint.', 503);
    }
  }
  return endpoint.toString();
}

export function isHeliusCredentialConfigured(): boolean {
  return Boolean(process.env.HELIUS_RPC_URL?.trim() || process.env.HELIUS_API_KEY?.trim());
}

export function isLaunchpadRpcConfigured(): boolean {
  // Both clusters have an official public RPC fallback. Helius is an optional
  // capacity upgrade, not a prerequisite for basic read-only telemetry.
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
    throw new LaunchpadRpcError('The configured Solana RPC endpoint could not be reached. Check its URL and network status.', 503);
  }

  if (!response.ok) {
    throw new LaunchpadRpcError('The configured Solana RPC endpoint returned HTTP ' + response.status + '.', 503);
  }

  let payload: { result?: T; error?: { code?: number; message?: string } };
  try {
    payload = await response.json() as typeof payload;
  } catch {
    throw new LaunchpadRpcError('The configured Solana RPC endpoint returned an invalid JSON-RPC response.', 502);
  }

  if (payload.error) {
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

  return payload.result as T;
}
