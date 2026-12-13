import 'server-only';

import { selectSolUsdFromPairs, WSOL_MINT, type DexScreenerSolPair } from '@/lib/sol-usd-price';

const SOL_PAIRS_URL = 'https://api.dexscreener.com/tokens/v1/solana/' + WSOL_MINT;

/**
 * Public, keyless SOL/USD fallback. It handles WSOL in either the base or quote position and selects the deepest valid
 * USD-liquidity observation.
 */
export async function getSolUsd(): Promise<number | null> {
  try {
    const response = await fetch(SOL_PAIRS_URL, {
      cache: 'force-cache',
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const pairs = await response.json() as DexScreenerSolPair[];
    return Array.isArray(pairs) ? selectSolUsdFromPairs(pairs) : null;
  } catch {
    return null;
  }
}
