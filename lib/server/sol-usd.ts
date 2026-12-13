import 'server-only';

const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const SOL_PAIRS_URL = 'https://api.dexscreener.com/tokens/v1/solana/' + WSOL_MINT;

type DexScreenerPair = {
  chainId?: string;
  baseToken?: { address?: string };
  quoteToken?: { address?: string };
  priceNative?: string | null;
  priceUsd?: string | null;
  liquidity?: { usd?: number | null } | null;
};

/**
 * Public, keyless SOL/USD fallback. It only trusts Solana pairs where WSOL is
 * the base asset and selects the deepest USD-liquidity observation.
 */
export async function getSolUsd(): Promise<number | null> {
  try {
    const response = await fetch(SOL_PAIRS_URL, {
      cache: 'force-cache',
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) return null;
    const pairs = await response.json() as DexScreenerPair[];
    if (!Array.isArray(pairs)) return null;
    const candidates = pairs
      .filter((pair) => pair.chainId === 'solana')
      .map((pair) => {
        const priceUsd = Number(pair.priceUsd);
        const priceNative = Number(pair.priceNative);
        const baseIsSol = pair.baseToken?.address?.toLowerCase() === WSOL_MINT.toLowerCase();
        const quoteIsSol = pair.quoteToken?.address?.toLowerCase() === WSOL_MINT.toLowerCase();
        const price = baseIsSol
          ? priceUsd
          : quoteIsSol && priceNative > 0
            ? priceUsd / priceNative
            : Number.NaN;
        return {
          price,
          liquidity: Number(pair.liquidity?.usd ?? 0),
        };
      })
      .filter((pair) =>
        Number.isFinite(pair.price)
        && pair.price > 0
        && Number.isFinite(pair.liquidity)
        && pair.liquidity > 0,
      )
      .sort((a, b) => b.liquidity - a.liquidity);

    return candidates[0]?.price ?? null;
  } catch {
    return null;
  }
}
