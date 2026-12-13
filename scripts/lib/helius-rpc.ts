let nextId = 0;

function endpoint(): string {
  const url = process.env.HELIUS_RPC_URL?.trim();
  const key = process.env.HELIUS_API_KEY?.trim();
  if (!url && !key) throw new Error('Set the existing HELIUS_RPC_URL or HELIUS_API_KEY deployment secret.');
  const parsed = new URL(url || 'https://mainnet.helius-rpc.com/');
  if (parsed.protocol !== 'https:') throw new Error('HELIUS_RPC_URL must use HTTPS.');
  if (key && /(^|\.)helius-rpc\.com$/i.test(parsed.hostname) && !parsed.searchParams.has('api-key')) {
    parsed.searchParams.set('api-key', key);
  }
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
  if (!response.ok) throw new Error('Helius RPC returned HTTP ' + response.status);
  const payload = await response.json() as { result?: T; error?: { code?: number; message?: string } };
  if (payload.error) throw new Error('Solana RPC ' + payload.error.code + ': ' + payload.error.message);
  if (!('result' in payload)) throw new Error('Helius RPC response did not contain a result.');
  return payload.result as T;
}
