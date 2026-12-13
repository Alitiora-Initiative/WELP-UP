export const WSOL_MINT = 'So11111111111111111111111111111111111111112';

export type DexScreenerSolPair = {
  chainId?: string;
  baseToken?: { address?: string };
  quoteToken?: { address?: string };
  priceNative?: string | null;
  priceUsd?: string | null;
  liquidity?: { usd?: number | null } | null;
};

/**
 * Convert a DEX Screener Solana pair list into a SOL/USD reference.
 * Supports WSOL as either base or quote and picks the deepest valid pool.
 */
export function selectSolUsdFromPairs(pairs: DexScreenerSolPair[]): number | null {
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
}
