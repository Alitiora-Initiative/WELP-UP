import { getRpcUrl } from '../../src/config/launchpad.ts';

let nextId = 0;

function endpoint(): string {
  const url = getRpcUrl();
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') throw new Error('The configured Solana RPC endpoint must use HTTPS.');
  return parsed.toString();
}

export async function heliusRpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(endpoint(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++nextId, method, params }),
    signal: AbortSignal.timeout(15_000),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Solana RPC returned HTTP ' + response.status);
  const payload = await response.json() as { result?: T; error?: { code?: number; message?: string } };
  if (payload.error) throw new Error('Solana RPC ' + payload.error.code + ': ' + payload.error.message);
  if (!('result' in payload)) throw new Error('Solana RPC response did not contain a result.');
  return payload.result as T;
}
