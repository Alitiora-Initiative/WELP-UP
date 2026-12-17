import 'server-only';

import { getRpcUrl } from '@/src/config/launchpad';

export class DevnetRpcError extends Error {
  constructor(message: string, readonly status = 503) {
    super(message);
    this.name = 'DevnetRpcError';
  }
}

let requestId = 0;

function devnetEndpoint() {
  const endpoint = new URL(getRpcUrl('devnet'));
  const host = endpoint.hostname.toLowerCase();
  if (endpoint.protocol !== 'https:' || !['devnet.helius-rpc.com', 'api.devnet.solana.com'].includes(host)) {
    throw new DevnetRpcError('Devnet data requests must use the official Solana Devnet RPC or Helius Devnet RPC.', 503);
  }
  return endpoint.toString();
}

/** Read-only RPC boundary pinned to Solana Devnet, independent of ACTIVE_CLUSTER. */
export async function devnetRpc<T>(method: string, params: unknown[] = [], timeoutMs = 12_000): Promise<T> {
  if (!method.startsWith('get') && !['minimumLedgerSlot', 'getGenesisHash'].includes(method)) {
    throw new DevnetRpcError('The Devnet market-data service permits read-only RPC methods only.', 403);
  }

  const response = await fetch(devnetEndpoint(), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++requestId, method, params }),
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  }).catch(() => {
    throw new DevnetRpcError('Solana Devnet RPC could not be reached.', 503);
  });

  if (response.status === 429) throw new DevnetRpcError('Solana Devnet RPC is rate-limited. Retry after a short pause.', 429);
  if (!response.ok) throw new DevnetRpcError('Solana Devnet RPC returned HTTP ' + response.status + '.', response.status >= 500 ? 503 : response.status);

  let payload: { result?: T; error?: { code?: number; message?: string } };
  try {
    payload = await response.json() as typeof payload;
  } catch {
    throw new DevnetRpcError('Solana Devnet RPC returned invalid JSON.', 502);
  }
  if (payload.error) throw new DevnetRpcError('Solana Devnet RPC error ' + (payload.error.code ?? '') + ': ' + (payload.error.message ?? 'request failed'), 502);
  if (!('result' in payload)) throw new DevnetRpcError('Solana Devnet RPC response did not contain a result.', 502);
  return payload.result as T;
}
