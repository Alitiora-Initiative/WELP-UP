export type LaunchpadDirectoryFilter = 'all' | 'live' | 'near-graduation' | 'graduated' | 'has-swaps';
export type LaunchpadDirectorySort = 'newest' | 'market-cap' | 'graduation';

export interface LaunchpadDirectoryPool {
  baseMint: string;
  creator: string;
  poolAddress: string;
  tokenName: string | null;
  tokenSymbol: string | null;
  migrated: boolean;
  hasSwap: boolean;
  progressBps: number;
  activationPoint: string;
  fdvUsd: string | null;
}

function activationSlot(value: string): bigint {
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

function marketCap(value: string | null): number {
  if (value === null) return -1;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : -1;
}

export function filterLaunchpadDirectory<T extends LaunchpadDirectoryPool>(
  pools: readonly T[],
  query: string,
  filter: LaunchpadDirectoryFilter,
): T[] {
  const term = query.trim().toLocaleLowerCase();
  return pools.filter((pool) => {
    const matchesQuery = !term
      || pool.baseMint.toLocaleLowerCase().includes(term)
      || pool.tokenName?.toLocaleLowerCase().includes(term) === true
      || pool.tokenSymbol?.toLocaleLowerCase().includes(term) === true
      || pool.creator.toLocaleLowerCase().includes(term)
      || pool.poolAddress.toLocaleLowerCase().includes(term);

    if (!matchesQuery) return false;
    if (filter === 'live') return !pool.migrated;
    if (filter === 'near-graduation') return !pool.migrated && pool.progressBps > 7_000;
    if (filter === 'graduated') return pool.migrated;
    if (filter === 'has-swaps') return pool.hasSwap;
    return true;
  });
}

export function sortLaunchpadDirectory<T extends LaunchpadDirectoryPool>(
  pools: readonly T[],
  sort: LaunchpadDirectorySort,
): T[] {
  return [...pools].sort((left, right) => {
    if (sort === 'newest') {
      const leftSlot = activationSlot(left.activationPoint);
      const rightSlot = activationSlot(right.activationPoint);
      return leftSlot === rightSlot ? 0 : leftSlot > rightSlot ? -1 : 1;
    }
    if (sort === 'market-cap') {
      return marketCap(right.fdvUsd) - marketCap(left.fdvUsd);
    }
    return right.progressBps - left.progressBps;
  });
}
