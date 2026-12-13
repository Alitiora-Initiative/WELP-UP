import 'server-only';

export class LaunchpadRpcError extends Error {
  readonly status: number;

  constructor(message: string, status = 503) {
    super(message);
    this.name = 'LaunchpadRpcError';
    this.status = status;
  }
}

let requestId = 0;

function heliusEndpoint(): string {
  const configuredUrl = process.env.HELIUS_RPC_URL?.trim();
  const apiKey = process.env.HELIUS_API_KEY?.trim();

  if (!configuredUrl && !apiKey) {
    throw new LaunchpadRpcError('Helius RPC is not configured. Add the existing HELIUS_RPC_URL or HELIUS_API_KEY secret; no database is required.', 503);
  }

  const endpoint = new URL(configuredUrl || 'https://mainnet.helius-rpc.com/');
  if (endpoint.protocol !== 'https:') {
    throw new LaunchpadRpcError('HELIUS_RPC_URL must use HTTPS.', 503);
  }

  if (
    apiKey &&
    /(^|\.)helius-rpc\.com$/i.test(endpoint.hostname) &&
    !endpoint.searchParams.has('api-key')
  ) {
    endpoint.searchParams.set('api-key', apiKey);
  }

  return endpoint.toString();
}

export function isLaunchpadRpcConfigured(): boolean {
  return Boolean(process.env.HELIUS_RPC_URL?.trim() || process.env.HELIUS_API_KEY?.trim());
}

export async function launchpadRpc<T>(
  method: string,
  params: unknown[] = [],
  timeoutMs = 12_000,
): Promise<T> {
  const endpoint = heliusEndpoint();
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
    throw new LaunchpadRpcError('Helius RPC could not be reached. Check the configured Helius endpoint and network status.', 503);
  }

  if (!response.ok) {
    throw new LaunchpadRpcError('Helius RPC returned HTTP ' + response.status + '.', 503);
  }

  let payload: { result?: T; error?: { code?: number; message?: string } };
  try {
    payload = await response.json() as typeof payload;
  } catch {
    throw new LaunchpadRpcError('Helius RPC returned an invalid JSON-RPC response.', 502);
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
