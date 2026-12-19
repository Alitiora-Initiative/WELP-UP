export type SavedCoinPriceAlert = {
  mint: string;
  targetUsd: number;
  lastPriceUsd: number;
  triggered: boolean;
};

export function isValidPriceAlert(value: unknown): value is SavedCoinPriceAlert {
  if (!value || typeof value !== 'object') return false;
  const alert = value as Partial<SavedCoinPriceAlert>;
  return typeof alert.mint === 'string' && alert.mint.length > 0
    && typeof alert.targetUsd === 'number' && Number.isFinite(alert.targetUsd) && alert.targetUsd > 0
    && typeof alert.lastPriceUsd === 'number' && Number.isFinite(alert.lastPriceUsd) && alert.lastPriceUsd > 0
    && typeof alert.triggered === 'boolean';
}

export function advancePriceAlerts(
  alerts: SavedCoinPriceAlert[],
  pricesUsd: ReadonlyMap<string, number | null>,
): { alerts: SavedCoinPriceAlert[]; crossedMints: string[] } {
  const crossedMints: string[] = [];
  const nextAlerts = alerts.map((alert) => {
    const price = pricesUsd.get(alert.mint);
    if (alert.triggered || price === null || price === undefined || !Number.isFinite(price) || price <= 0) return alert;
    const crossed = alert.lastPriceUsd < alert.targetUsd && price >= alert.targetUsd;
    if (crossed) crossedMints.push(alert.mint);
    return { ...alert, lastPriceUsd: price, triggered: crossed };
  });
  return { alerts: nextAlerts, crossedMints };
}
