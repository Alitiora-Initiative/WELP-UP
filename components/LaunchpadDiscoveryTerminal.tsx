'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  BellRing,
  Clock3,
  Copy,
  Check,
  Download,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import './launchpad-terminal.css';
import { filterLaunchpadDirectory, sortLaunchpadDirectory, type LaunchpadDirectoryFilter, type LaunchpadDirectorySort } from '@/lib/launchpad-directory';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';
import { advancePriceAlerts, isValidPriceAlert, type SavedCoinPriceAlert } from '@/lib/launchpad-price-alerts';

type Pool = {
  poolAddress: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  partnerFeeClaimer: string;
  creator: string;
  baseMint: string;
  tokenName: string | null;
  tokenSymbol: string | null;
  tokenImage: string | null;
  quoteReserveSol: string;
  spotPriceSol: string | null;
  spotPriceUsd: string | null;
  fdvSol: string | null;
  fdvUsd: string | null;
  supplyTokens: string | null;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  migrationProgress: number;
  poolKind: 'virtual' | 'transfer-hook';
  poolType: 'spl' | 'token-2022' | 'unknown';
  hasSwap: boolean;
  activationPoint: string;
  antiSniperActive: boolean;
  antiSniperPeriodsRemaining: number;
  antiSniperSecondsRemaining: number;
  currentFeePercent: string | null;
  creatorQuoteFeeRaw: string;
  partnerQuoteFeeRaw: string;
  protocolQuoteFeeRaw: string;
  totalTradingQuoteFeeRaw: string;
};

type PoolFeed = {
  state?: string;
  error?: string;
  launchpadConfig?: {
    address?: string;
    partnerFeeClaimer?: string;
    launchTransactionsEnabled?: boolean;
    blockers?: string[];
  };
  configAddress?: string;
  partnerFeeClaimer?: string;
  migrationQuoteThresholdSol?: string;
  initialVirtualMarketCapSol?: string;
  graduationMarketCapSol?: string;
  launchpadTargets?: {
    initialVirtualMarketCapSol?: string;
    graduationMarketCapSol?: string;
    migrationQuoteThresholdSol?: string;
  };
  launchpadConfigs?: Array<{
    tier: 'blitz' | 'titan';
    state: string;
    address: string;
    isPartnerOwned?: boolean;
    partnerFeeClaimer?: string;
    error?: string;
  }>;
  scanErrors?: Array<{ tier: 'blitz' | 'titan'; error: string }>;
  tiers?: Array<{
    tier: 'blitz' | 'titan';
    configAddress: string;
    verifiedConfigCount?: number;
    initialVirtualMarketCapSol: string;
    graduationMarketCapSol: string;
    migrationQuoteThresholdSol: string;
  }>;
  migrationPolicy?: {
    cluster: 'mainnet-beta' | 'devnet';
    publishedWsolKeeperThresholdSol: string;
    keeperDocumentationUrl: string;
    manualMigratorUrl: string;
    manualMigrationSubmissionEnabled: boolean;
    dammV2PositionFeeClaimsEnabled: boolean;
    profiles: Array<{
      tier: 'blitz' | 'titan';
      configAddress: string;
      policy: {
        destination: string;
        onChainMigrationConfigured: boolean;
        migrationQuoteThresholdSol: string;
        keeper: { wsolRuleApplies: boolean; publishedWsolThresholdMatches: boolean; note: string };
        lpAllocation: {
          partnerPermanentLockedPercent: number;
          creatorPermanentLockedPercent: number;
          partnerUnlockedPercent: number;
          creatorUnlockedPercent: number;
          partnerVestingPercent: number;
          creatorVestingPercent: number;
          matchesWelpConfiguredTarget: boolean;
          isConfigurationOnly: boolean;
          actualPositionLockVerified: boolean;
        };
      };
    }>;
  };
  solUsd?: number | null;
  total?: number;
  truncated?: boolean;
  new?: Pool[];
  graduating?: Pool[];
  graduated?: Pool[];
  updatedAt?: string;
};

function rpcRetryDelayMs(value: string | null): number {
  if (!value?.trim()) return 60_000;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 60_000;
}

function shortAddress(value: string) {
  return value.length > 15 ? value.slice(0, 6) + '…' + value.slice(-5) : value;
}

function usd(value: string | null) {
  if (value === null) return 'Unavailable';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'Unavailable';
  return '$' + number.toLocaleString('en-US', { maximumFractionDigits: number >= 1000 ? 0 : 6 });
}

function sol(value: string | null) {
  if (value === null) return '—';
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' SOL'
    : '—';
}

function PoolCard({ pool, saved = false, onToggleSaved = () => {}, alert, editingAlert = false, onEditAlert = () => {}, onSaveAlert = () => {}, onRemoveAlert = () => {} }: {
  pool: Pool; saved?: boolean; onToggleSaved?: (mint: string) => void; alert?: SavedCoinPriceAlert; editingAlert?: boolean;
  onEditAlert?: (mint: string) => void; onSaveAlert?: (mint: string, targetUsd: number) => void; onRemoveAlert?: (mint: string) => void;
}) {
  const router = useRouter();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [targetUsd, setTargetUsd] = useState('');
  const [alertError, setAlertError] = useState('');
  const destination = '/token/' + pool.baseMint;

  async function copyMint(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(pool.baseMint);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    window.setTimeout(() => setCopyState('idle'), 1800);
  }

  function openToken() {
    router.push(destination);
  }

  function editAlert() {
    const current = Number(pool.spotPriceUsd);
    setTargetUsd(alert ? String(alert.targetUsd) : Number.isFinite(current) && current > 0 ? String(Number((current * 1.1).toPrecision(6))) : '');
    setAlertError('');
    onEditAlert(pool.baseMint);
  }

  function submitAlert(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const target = Number(targetUsd);
    const current = Number(pool.spotPriceUsd);
    if (!Number.isFinite(target) || target <= 0) { setAlertError('Enter a price greater than zero.'); return; }
    if (!Number.isFinite(current) || current <= 0) { setAlertError('A live USD price is needed before setting an alert.'); return; }
    if (target <= current) { setAlertError('Set a target above the current price to alert on an upward crossing.'); return; }
    onSaveAlert(pool.baseMint, target);
  }

  return (
    <article
      className="wl-pool-card"
      role="link"
      tabIndex={0}
      aria-label={'Open ' + (pool.tokenName || pool.tokenSymbol || shortAddress(pool.baseMint)) + ' token details'}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('a,button')) return;
        openToken();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openToken();
        }
      }}
    >
      <div className="wl-pool-card-top">
        <div className="wl-pool-token-mark">
          {pool.tokenImage
            ? <Image src={pool.tokenImage} alt="" width={29} height={29} unoptimized />
            : (pool.tokenSymbol?.slice(0, 1) || '◎')}
        </div>
        <div className="wl-pool-token-name">
          <strong>{pool.tokenName || shortAddress(pool.baseMint)}</strong>
          <small>{pool.tokenSymbol ? '$' + pool.tokenSymbol : shortAddress(pool.baseMint)}</small>
        </div>
        <div className="wl-pool-card-tags">
          <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
            {pool.migrated ? 'DAMM v2' : 'DBC'}
          </span>
          <span className="wl-pool-tier">{pool.launchTier === 'titan' ? 'TITAN · 85 SOL' : 'BLITZ · 35 SOL'}</span>
          <span className={ACTIVE_CLUSTER === 'devnet' ? 'wl-pool-network is-devnet' : 'wl-pool-network'}>
            {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET · TEST ONLY' : 'MAINNET'}
          </span>
        </div>
        <button type="button" className="wl-save-pool" aria-pressed={saved} aria-label={saved ? 'Remove from saved coins' : 'Save coin'} onClick={(event) => { event.stopPropagation(); onToggleSaved(pool.baseMint); }}>
          {saved ? 'Saved' : '☆ Save'}
        </button>
      </div>

      {saved ? <div className="wl-price-alert-control">
        <div className="wl-price-alert-row">
          <span>{alert ? <><BellRing size={13} /> {alert.triggered ? 'Target reached at ' : 'Alert at '}{usd(String(alert.targetUsd))}</> : 'No price alert set'}</span>
          <button type="button" onClick={(event) => { event.stopPropagation(); if (editingAlert) onEditAlert(''); else editAlert(); }} aria-expanded={editingAlert}>
            <Bell size={13} /> {editingAlert ? 'Close' : alert ? 'Edit alert' : 'Set price alert'}
          </button>
        </div>
        {editingAlert ? <form className="wl-price-alert-form" onSubmit={submitAlert} onClick={(event) => event.stopPropagation()}>
          <label>Target price (USD)<input type="number" min="0" step="any" inputMode="decimal" value={targetUsd} onChange={(event) => { setTargetUsd(event.target.value); setAlertError(''); }} aria-label="Target price in USD" required /></label>
          <button type="submit">{alert ? 'Update alert' : 'Save alert'}</button>
          {alert ? <button type="button" className="wl-price-alert-remove" onClick={() => onRemoveAlert(pool.baseMint)}>Remove</button> : null}
          {alertError ? <span role="alert">{alertError}</span> : <small>Checks the live USD spot price when the coin list refreshes (about once a minute).</small>}
        </form> : null}
      </div> : null}

      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label">
            <span>Quote reserve progress</span>
            <strong>{pool.progressPercent}%</strong>
          </div>
          <div className="wl-progress-track">
            <span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} />
          </div>
        </div>
      ) : null}

      <div className="wl-pool-ca">
        <code>{shortAddress(pool.baseMint)}</code>
        <button type="button" onClick={copyMint} aria-label="Copy token contract address">
          {copyState === 'copied' ? <Check size={12} /> : <Copy size={12} />}
          {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy CA'}
        </button>
      </div>

      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div>
          <small>SUPPLY</small>
          <b>{pool.supplyTokens
            ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 })
            : 'Unavailable'}</b>
        </div>
      </div>

      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated
          ? <span className="wl-lock-note">Position and escrow data not verified</span>
          : pool.antiSniperActive
            ? <span className="wl-anti-sniper">
                Anti-sniper {pool.currentFeePercent ?? '—'}% · {pool.antiSniperPeriodsRemaining} periods (~{Math.ceil(pool.antiSniperSecondsRemaining)}s)
              </span>
            : <span>{pool.poolType === 'spl' ? 'SPL curve · fee floor reached' : 'Curve · fee floor reached'}</span>}
      </div>

      <div className="wl-pool-card-actions">
        <Link href={destination} className="wl-pool-primary">
          View token details <ArrowUpRight size={13} />
        </Link>
        <a
          href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress) + (ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '')}
          target="_blank"
          rel="noreferrer"
          aria-label="View pool on Solscan"
        >
          <ExternalLink size={14} />
        </a>
      </div>
    </article>
  );
}

function PoolColumn({
  title,
  description,
  pools,
  loading,
  empty,
  tone,
  savedMints = [],
  compareMints = [],
  onToggleSaved = () => {},
  onToggleCompare = () => {},
  priceAlerts = [],
  editingAlertMint = '',
  onEditAlert = () => {},
  onSaveAlert = () => {},
  onRemoveAlert = () => {},
}: {
  title: string;
  description: string;
  pools: Pool[];
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
  savedMints?: string[];
  compareMints?: string[];
  onToggleSaved?: (mint: string) => void;
  onToggleCompare?: (mint: string) => void;
  priceAlerts?: SavedCoinPriceAlert[];
  editingAlertMint?: string;
  onEditAlert?: (mint: string) => void;
  onSaveAlert?: (mint: string, targetUsd: number) => void;
  onRemoveAlert?: (mint: string) => void;
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div>
          <span className="wl-column-kicker">
            {tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}
          </span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <div key={pool.poolAddress} className="wl-directory-card-wrap">
            <label className="wl-compare-check"><input type="checkbox" checked={compareMints.includes(pool.baseMint)} disabled={!compareMints.includes(pool.baseMint) && compareMints.length >= 3} onChange={() => onToggleCompare(pool.baseMint)} /> Compare</label>
            <PoolCard pool={pool} saved={savedMints.includes(pool.baseMint)} onToggleSaved={onToggleSaved} alert={priceAlerts.find((item) => item.mint === pool.baseMint)} editingAlert={editingAlertMint === pool.baseMint} onEditAlert={onEditAlert} onSaveAlert={onSaveAlert} onRemoveAlert={onRemoveAlert} />
          </div>
        )) : (
          <div className="wl-empty-pools">
            {loading ? <RefreshCw size={17} className="wl-spin" /> : <Activity size={18} />}
            <strong>{loading ? 'Reading Solana state' : 'No matching on-chain pools'}</strong>
            <span>{empty}</span>
          </div>
        )}
      </div>
    </section>
  );
}

export function LaunchpadDiscoveryTerminal({ directory = false, stages = false, liquidity = false }: { directory?: boolean; stages?: boolean; liquidity?: boolean }) {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState(() => typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('q') ?? '');
  const [refreshedAt, setRefreshedAt] = useState('');
  const [nextRefreshAllowedAt, setNextRefreshAllowedAt] = useState(0);
  const [directoryFilter, setDirectoryFilter] = useState<LaunchpadDirectoryFilter>(() => {
    if (typeof window === 'undefined') return 'all';
    const value = new URLSearchParams(window.location.search).get('filter');
    return value === 'live' || value === 'near-graduation' || value === 'graduated' || value === 'has-swaps' ? value : 'all';
  });
  const [directorySort, setDirectorySort] = useState<LaunchpadDirectorySort>(() => {
    if (typeof window === 'undefined') return 'newest';
    const value = new URLSearchParams(window.location.search).get('sort');
    return value === 'market-cap' || value === 'graduation' ? value : 'newest';
  });
  const [directoryPage, setDirectoryPage] = useState(1);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareFailed, setShareFailed] = useState(false);
  const [savedMints, setSavedMints] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const value: unknown = JSON.parse(localStorage.getItem('welp-saved-coins') || '[]');
      return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : [];
    } catch { return []; }
  });
  const [priceAlerts, setPriceAlerts] = useState<SavedCoinPriceAlert[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const value: unknown = JSON.parse(localStorage.getItem('welp-saved-coin-price-alerts') || '[]');
      return Array.isArray(value) ? value.filter(isValidPriceAlert) : [];
    } catch { return []; }
  });
  const [editingAlertMint, setEditingAlertMint] = useState('');
  const [alertNotice, setAlertNotice] = useState('');
  const [notificationState, setNotificationState] = useState<'idle' | 'enabled' | 'blocked'>('idle');
  const [compareMints, setCompareMints] = useState<string[]>([]);
  const [savedOnly, setSavedOnly] = useState(false);
  const directoryPageSize = 24;

  const copyDirectoryLink = async () => {
    const url = new URL(window.location.href);
    for (const key of ['q', 'filter', 'sort']) url.searchParams.delete(key);
    if (query.trim()) url.searchParams.set('q', query.trim());
    if (directoryFilter !== 'all') url.searchParams.set('filter', directoryFilter);
    if (directorySort !== 'newest') url.searchParams.set('sort', directorySort);
    try {
      await navigator.clipboard.writeText(url.toString());
      setShareCopied(true);
      setShareFailed(false);
    } catch {
      setShareCopied(false);
      setShareFailed(true);
    }
    window.setTimeout(() => { setShareCopied(false); setShareFailed(false); }, 2200);
  };

  const refresh = useCallback(async () => {
    if (Date.now() < nextRefreshAllowedAt) return;
    try {
      const response = await fetch('/api/pools', { cache: 'default' });
      const body = await response.text();
      let data: PoolFeed;
      try {
        const parsed: unknown = JSON.parse(body);
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid pool feed');
        data = parsed as PoolFeed;
      } catch {
        throw new Error(`The live pool feed returned invalid data (HTTP ${response.status}).`);
      }
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500) {
          const cooldown = Math.max(60_000, rpcRetryDelayMs(response.headers.get('Retry-After')));
          setNextRefreshAllowedAt(Date.now() + cooldown);
          setError('Solana RPC is busy. Keeping the last verified pool data and retrying after ' + Math.ceil(cooldown / 1_000) + ' seconds.');
        } else {
          setError(data.error || 'On-chain DBC pool data is unavailable.');
        }
        return;
      }
      setNextRefreshAllowedAt(0);
      setFeed(data);
      setError(data.state === 'rpc_unavailable'
        ? (data.error || 'On-chain DBC pool data is unavailable.')
        : '');
      setRefreshedAt(new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }));
    } catch (caught) {
      setNextRefreshAllowedAt(Date.now() + 60_000);
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state. Retrying in 60 seconds.');
    } finally {
      setLoading(false);
    }
  }, [nextRefreshAllowedAt]);

  const toggleSavedMint = (mint: string) => {
    const removing = savedMints.includes(mint);
    setSavedMints((current) => {
      const next = current.includes(mint) ? current.filter((item) => item !== mint) : [...current, mint];
      try { localStorage.setItem('welp-saved-coins', JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
    if (removing) {
      setPriceAlerts((alerts) => alerts.filter((alert) => alert.mint !== mint));
      setEditingAlertMint('');
    }
  };

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => {
      if (Date.now() >= nextRefreshAllowedAt) void refresh();
    }, 60_000);
    const visible = () => {
      if (document.visibilityState === 'visible' && Date.now() >= nextRefreshAllowedAt) void refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh, nextRefreshAllowedAt]);

  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);

  const savePriceAlert = (mint: string, targetUsd: number) => {
    const pool = allPools.find((item) => item.baseMint === mint);
    const currentPrice = Number(pool?.spotPriceUsd);
    if (!savedMints.includes(mint) || !Number.isFinite(currentPrice) || currentPrice <= 0) return;
    setPriceAlerts((alerts) => {
      const next: SavedCoinPriceAlert[] = [...alerts.filter((alert) => alert.mint !== mint), {
        mint, targetUsd, lastPriceUsd: currentPrice, triggered: false,
      }];
      try { localStorage.setItem('welp-saved-coin-price-alerts', JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
    setEditingAlertMint('');
    setAlertNotice('Price alert set. It will notify you when this coin crosses the target while the coin list is open.');
  };

  const removePriceAlert = (mint: string) => {
    setPriceAlerts((alerts) => {
      const next = alerts.filter((alert) => alert.mint !== mint);
      try { localStorage.setItem('welp-saved-coin-price-alerts', JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
    setEditingAlertMint('');
    setAlertNotice('Price alert removed.');
  };

  const enablePriceNotifications = async () => {
    if (!('Notification' in window)) {
      setNotificationState('blocked');
      setAlertNotice('Desktop notifications are not supported by this browser. In-page alerts still work while the coin list is open.');
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationState(permission === 'granted' ? 'enabled' : 'blocked');
    setAlertNotice(permission === 'granted'
      ? 'Desktop price notifications are enabled for this browser.'
      : 'Browser notifications were not allowed. In-page alerts still work while the coin list is open.');
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = new Set(savedMints);
      const prices = new Map(allPools.map((pool) => {
        const price = Number(pool.spotPriceUsd);
        return [pool.baseMint, Number.isFinite(price) && price > 0 ? price : null] as const;
      }));
      const retained = priceAlerts.filter((alert) => saved.has(alert.mint));
      const result = advancePriceAlerts(retained, prices);
      if (JSON.stringify(result.alerts) !== JSON.stringify(priceAlerts)) {
        setPriceAlerts(result.alerts);
        try { localStorage.setItem('welp-saved-coin-price-alerts', JSON.stringify(result.alerts)); } catch { /* Storage may be unavailable. */ }
      }
      if (result.crossedMints.length) {
        const names = result.crossedMints.map((mint) => {
          const pool = allPools.find((item) => item.baseMint === mint);
          return (pool?.tokenSymbol ? '$' + pool.tokenSymbol : pool?.tokenName || shortAddress(mint)) + ' reached ' + usd(String(priceAlerts.find((alert) => alert.mint === mint)?.targetUsd));
        });
        setAlertNotice('Price alert reached: ' + names.join(', ') + '.');
        if ('Notification' in window && Notification.permission === 'granted') {
          try { new Notification('WELP price alert', { body: names.join(', ') + '.', tag: 'welp-saved-coin-price-alert' }); } catch { /* Browser may suppress notifications while unavailable. */ }
        }
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [allPools, savedMints, priceAlerts]);

  const exportSavedCoins = () => {
    const rows = allPools.filter((pool) => savedMints.includes(pool.baseMint));
    if (!rows.length) return;
    const cell = (value: string | null | undefined) => '"' + String(value ?? '').replaceAll('"', '""') + '"';
    const csv = [
      ['Name', 'Symbol', 'Mint', 'Pool', 'Creator', 'State', 'FDV USD'].map(cell).join(','),
      ...rows.map((pool) => [pool.tokenName, pool.tokenSymbol, pool.baseMint, pool.poolAddress, pool.creator, pool.migrated ? 'DAMM v2' : 'DBC', pool.fdvUsd].map(cell).join(',')),
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'welp-saved-coins.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
  };

  const matches = useMemo(() => {
    const saved = (pool: Pool) => !savedOnly || savedMints.includes(pool.baseMint);
    const term = query.trim().toLowerCase();
    if (!term) {
      return {
        fresh: (feed?.new ?? []).filter(saved),
        graduating: (feed?.graduating ?? []).filter(saved),
        graduated: (feed?.graduated ?? []).filter(saved),
      };
    }
    const filterPool = (pool: Pool) => saved(pool) && (
      pool.baseMint.toLowerCase().includes(term)
      || pool.creator.toLowerCase().includes(term)
      || pool.poolAddress.toLowerCase().includes(term)
      || pool.tokenSymbol?.toLowerCase().includes(term)
      || pool.tokenName?.toLowerCase().includes(term));

    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [feed, query, savedOnly, savedMints]);

  const directoryPools = useMemo(
    () => sortLaunchpadDirectory(filterLaunchpadDirectory(allPools, query, directoryFilter).filter((pool) => !savedOnly || savedMints.includes(pool.baseMint)), directorySort),
    [allPools, query, directoryFilter, directorySort, savedOnly, savedMints],
  );
  const directoryPageCount = Math.max(1, Math.ceil(directoryPools.length / directoryPageSize));
  const safeDirectoryPage = Math.min(directoryPage, directoryPageCount);
  const visibleDirectoryPools = directoryPools.slice(
    (safeDirectoryPage - 1) * directoryPageSize,
    safeDirectoryPage * directoryPageSize,
  );
  const comparedPools = allPools.filter((pool) => compareMints.includes(pool.baseMint));

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) =>
      !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null,
    );
    return [...candidates].sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);

  const verifiedPartnerTiers = new Set(
    (feed?.launchpadConfigs ?? [])
      .filter((item) => item.isPartnerOwned === true && item.state === 'ready' && Boolean(item.address))
      .map((item) => item.tier),
  );
  const verifiedPartnerTierCount = verifiedPartnerTiers.size;
  const partnerConfigStatusAvailable = Array.isArray(feed?.launchpadConfigs);
  const partnerConfigsVerified = verifiedPartnerTiers.has('blitz') && verifiedPartnerTiers.has('titan');
  const activeLiquidityPools = [...(feed?.new ?? []), ...(feed?.graduating ?? [])];
  const migratedPools = (feed?.graduated ?? []).filter((pool) => pool.migrated);

  if (liquidity) {
    return (
      <main className="wl-launchpad wl-liquidity-page">
        <header className="wl-stage-intro">
          <div>
            <div className="wl-eyebrow"><i /> LIVE CURVE + MIGRATION DATA</div>
            <h1>Liquidity <span>and locks.</span></h1>
            <p>Track active DBC curves and confirmed DAMM v2 migrations. The on-chain destination and locked-LP allocation are shown separately from keeper eligibility and actual position/escrow proof.</p>
          </div>
          <button type="button" className="wl-liquidity-refresh" onClick={() => void refresh()}>
            <RefreshCw size={14} /> Refresh live data
          </button>
        </header>
        {error ? <p className="wl-liquidity-error" role="status">{error}</p> : null}
        <section className="wl-liquidity-policy" aria-labelledby="wl-liquidity-policy-title">
          <div className="wl-liquidity-policy-heading">
            <div>
              <div className="wl-eyebrow"><i /> MIGRATION ROUTE CONFIGURATION</div>
              <h2 id="wl-liquidity-policy-title">DBC graduation to DAMM v2</h2>
            </div>
            <span className="wl-lock-status-unknown">KEEPER ELIGIBILITY NOT ASSUMED</span>
          </div>
          <p>WELP’s verified DBC PoolConfigs select DAMM v2. Their decoded configuration targets 50% permanently locked for the partner and 50% permanently locked for the creator, with zero unlocked or vesting allocation. These are on-chain configuration settings—not proof that a DAMM v2 pool or position NFTs already exist.</p>
          {feed?.migrationPolicy?.profiles?.length ? (
            <div className="wl-liquidity-policy-profiles">
              {feed.migrationPolicy.profiles.map((profile) => (
                <article key={profile.configAddress}>
                  <div><strong>{profile.tier.toUpperCase()}</strong><span>{profile.policy.migrationQuoteThresholdSol} SOL quote threshold</span></div>
                  <dl>
                    <div><dt>Destination</dt><dd>{profile.policy.destination}</dd></div>
                    <div><dt>Partner permanent lock</dt><dd>{profile.policy.lpAllocation.partnerPermanentLockedPercent}%</dd></div>
                    <div><dt>Creator permanent lock</dt><dd>{profile.policy.lpAllocation.creatorPermanentLockedPercent}%</dd></div>
                    <div><dt>Unlocked / vesting</dt><dd>{profile.policy.lpAllocation.partnerUnlockedPercent + profile.policy.lpAllocation.creatorUnlockedPercent}% / {profile.policy.lpAllocation.partnerVestingPercent + profile.policy.lpAllocation.creatorVestingPercent}%</dd></div>
                    <div><dt>Matches WELP target</dt><dd>{profile.policy.lpAllocation.matchesWelpConfiguredTarget ? 'Yes · config verified' : 'No · review required'}</dd></div>
                    <div><dt>Published WSOL keeper row</dt><dd>{profile.policy.keeper.wsolRuleApplies ? profile.policy.keeper.publishedWsolThresholdMatches ? 'Matches 10 SOL rule' : 'Does not match 10 SOL rule' : 'Not assessed for this quote mint'}</dd></div>
                  </dl>
                  <p>{profile.policy.keeper.note}</p>
                  <small>PoolConfig {shortAddress(profile.configAddress)}</small>
                </article>
              ))}
            </div>
          ) : (
            <p>{loading ? 'Loading verified on-chain migration configuration…' : 'Verified migration configuration is currently unavailable; no keeper or lock assumption is made.'}</p>
          )}
          <p className="wl-liquidity-policy-caveat">Meteora also documents additional conditional keeper rules. WELP does not currently verify those conditions for each pool, so automatic migration eligibility is unconfirmed. WELP’s own manual migration submission and DAMM v2 position-fee claim features are not enabled.</p>
          <div className="wl-liquidity-policy-links">
            <a href={feed?.migrationPolicy?.keeperDocumentationUrl || 'https://docs.meteora.ag/developer-guides/dbc'} target="_blank" rel="noreferrer">Meteora keeper rules <ExternalLink size={13} /></a>
            <a href={feed?.migrationPolicy?.manualMigratorUrl || 'https://migrator.meteora.ag/'} target="_blank" rel="noreferrer">Meteora Manual Migrator <ExternalLink size={13} /></a>
          </div>
        </section>
        <div className="wl-liquidity-columns">
          <PoolColumn
            title="Active bonding curves"
            description="Pools that have not migrated from their DBC curve."
            pools={activeLiquidityPools}
            loading={loading}
            empty="No active curve data is available from the current RPC response."
            tone="new"
          />
          <PoolColumn
            title="Graduated pools"
            description="Migrations confirmed by the live pool feed."
            pools={migratedPools}
            loading={loading}
            empty="No migrated pools are currently reported by the live feed."
            tone="graduated"
          />
        </div>
        <section className="wl-liquidity-locks" aria-labelledby="wl-liquidity-locks-title">
          <header>
            <div>
              <div className="wl-eyebrow"><i /> ON-CHAIN POSITION EVIDENCE</div>
              <h2 id="wl-liquidity-locks-title">LP lock records</h2>
              <p>Migration status is not proof of a locked position. Unknown fields stay unknown until their accounts can be decoded.</p>
            </div>
            <span className="wl-lock-status-unknown">LOCK DATA UNKNOWN</span>
          </header>
          {migratedPools.length ? (
            <div className="wl-liquidity-records">
              {migratedPools.map((pool) => (
                <article className="wl-liquidity-record" key={pool.poolAddress}>
                  <div>
                    <strong>{pool.tokenName || shortAddress(pool.baseMint)}</strong>
                    <span>{pool.tokenSymbol ? '$' + pool.tokenSymbol + ' · ' : ''}{pool.launchTier.toUpperCase()} · {shortAddress(pool.baseMint)}</span>
                  </div>
                  <span className="wl-lock-status-unknown">Unknown</span>
                  <dl>
                    <div><dt>Position NFT</dt><dd>Not verified</dd></div>
                    <div><dt>Escrow</dt><dd>Not verified</dd></div>
                    <div><dt>Locked amount</dt><dd>Unavailable</dd></div>
                    <div><dt>Unlock date</dt><dd>Unavailable</dd></div>
                  </dl>
                  <a href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress) + (ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '')} target="_blank" rel="noreferrer">
                    View source pool <ExternalLink size={13} />
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <div className="wl-liquidity-empty">
              <ShieldCheck size={18} />
              <strong>{loading ? 'Reading migration state' : error ? 'Lock data not checked' : 'No verified lock records'}</strong>
              <span>{loading
                ? 'Checking the connected Solana RPC for migrated pools.'
                : error
                  ? 'Pool state is unavailable, so migration and lock details cannot be checked right now.'
                  : 'The live feed has no migrated pools with position and escrow evidence to display.'}</span>
            </div>
          )}
          <p className="wl-liquidity-disclaimer">The current pool feed does not expose decoded DAMM v2 position NFTs or escrow accounts. No lock percentage, unlock date, or permanent-lock claim is inferred from configuration alone.</p>
        </section>
      </main>
    );
  }

  return (
    <main className={directory ? 'wl-launchpad wl-directory' : stages ? 'wl-launchpad wl-launch-stages' : 'wl-launchpad'}>
      {directory ? (
        <section className="wl-directory-intro">
          <div>
            <div className="wl-eyebrow"><i /> LIVE ON-CHAIN DIRECTORY</div>
            <h1>All launched coins</h1>
            <p>Coins are discovered from verified Blitz and Titan Meteora DBC configs, including matching creator-owned Blitz supply profiles. No sample listings or manually entered token cards are used. Every listing is labelled with its tier and network.</p>
            <Link href="/devnet-evidence" className="wl-evidence-route-link">View historical Devnet test records <ArrowUpRight size={13} /></Link>
          </div>
          <strong>{feed?.total ?? 0}<span> discovered pools</span></strong>
        </section>
      ) : null}
      {!directory ? (
        <section className="wl-stage-intro">
          <div>
            <div className="wl-eyebrow"><i /> LIVE POOL LIFECYCLE</div>
            <h1>Every pool, <span>its next stage.</span></h1>
            <p>Follow verified Meteora DBC pools from first discovery through the graduation threshold and into DAMM v2.</p>
          </div>
          <div className="wl-stage-actions">
            <Link href="/coins" className="wl-hero-secondary">Browse all coins <ArrowUpRight size={14} /></Link>
            <Link href="/liquidity" className="wl-hero-secondary">Liquidity &amp; locks <ArrowUpRight size={14} /></Link>
          </div>
        </section>
      ) : null}
      {!directory && !stages ? (
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / ON-CHAIN POOLS</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>
            Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices,
            fee accrual and migration state are read directly from Solana RPC.
          </p>
          <p className="wl-hero-launch-help">Pool setup: connect your Solana wallet, choose a launch profile, pin the token details, and confirm or reuse your creator PoolConfig. Then enter a positive first-buy SOL amount and prepare the live pool quote. Review rent, fees, and minimum token output before approving the pool transaction. If your config is already confirmed, continue to the pool quote step.</p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Launch a token <ArrowUpRight size={15} /></Link>
            <Link href="/coins" className="wl-hero-secondary">Explore all coins <ArrowUpRight size={14} /></Link>
            <Link href="/pool-stages" className="wl-hero-secondary">Pool stages <ArrowUpRight size={14} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator &amp; partner fees <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div>
            <span>SOL / USD</span>
            <strong>{feed?.solUsd
              ? '$' + feed.solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })
              : '—'}</strong>
            <small>Public DEX Screener SOL pairs</small>
          </div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified across Blitz and Titan configs</small></div>
          <div>
            <span>INITIAL VIRTUAL FDV</span>
            <strong>{feed?.tiers?.length
              ? feed.tiers.map((tier) => (tier.tier === 'blitz' ? 'Blitz ' : 'Titan ') + tier.initialVirtualMarketCapSol + ' SOL').join(' · ')
              : 'Blitz 18 · Titan 28 SOL'}</strong>
            <small>{feed?.tiers?.length === 2 ? 'Initial FDV verified from both tier configs' : 'FDV target · checked per tier'}</small>
          </div>
          <div>
            <span>GRADUATION FDV</span>
            <strong>{feed?.tiers?.length
              ? feed.tiers.map((tier) => (tier.tier === 'blitz' ? 'Blitz ' : 'Titan ') + tier.graduationMarketCapSol + ' SOL').join(' · ')
              : 'Blitz 35 · Titan 85 SOL'}</strong>
            <small>{feed?.tiers?.length === 2 ? 'Graduation FDV verified from both tier configs' : 'FDV target · checked per tier'}</small>
          </div>
          <div>
            <span>MIGRATION THRESHOLD</span>
            <strong>{feed?.tiers?.length
              ? feed.tiers.map((tier) => (tier.tier === 'blitz' ? 'Blitz ' : 'Titan ') + tier.migrationQuoteThresholdSol + ' SOL').join(' · ')
              : 'Blitz 14.617 · Titan 30.996 SOL'}</strong>
            <small>Quote-reserve thresholds, not FDV targets</small>
          </div>
        </div>
      </section>
      ) : null}

      {!directory && !stages ? (
      <section className="wl-king-card">
        <div className="wl-king-label">
          <Activity size={14} />
          {leader ? 'LEADING ACTIVE CURVE' : 'SHARED PARTNER CONFIG STATUS'}
          <span>{partnerConfigsVerified ? '2 OF 2 VERIFIED' : partnerConfigStatusAvailable ? verifiedPartnerTierCount + ' OF 2 VERIFIED' : 'LIVE CHECK'}</span>
        </div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div>
                <small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small>
                <h2>{leader.tokenName || shortAddress(leader.baseMint)}</h2>
                <p>{leader.tokenSymbol ? '$' + leader.tokenSymbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p>
              </div>
              <div className="wl-king-progress">
                <strong>{leader.progressPercent}%</strong>
                <span>migration progress</span>
              </div>
            </div>
            <div className="wl-king-bottom">
              <span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span>
              <Link href={'/token/' + leader.baseMint}>View details <ArrowUpRight size={13} /></Link>
            </div>
          </>
        ) : (
          <div className="wl-king-empty">
            <Activity size={18} />
            <div>
              <strong>
                {loading && !feed
                  ? 'Verifying shared partner PoolConfigs'
                  : partnerConfigsVerified
                    ? 'Blitz and Titan partner configs verified'
                    : partnerConfigStatusAvailable
                      ? 'Partner config verification incomplete'
                      : 'Partner config status unavailable'}
              </strong>
              <span>
                {loading && !feed
                  ? 'Checking the two recorded Mainnet PoolConfig accounts against live Solana state. This is not an initialization action.'
                  : partnerConfigsVerified
                    ? feed?.state === 'partial'
                      ? 'Both shared Mainnet PoolConfigs are live-verified and permanently closed to repeat setup. Pool discovery is temporarily incomplete; the active-curve card will appear when a pool with an observed swap is returned.'
                      : 'Both shared Mainnet PoolConfigs are live-verified and permanently closed to repeat setup. No active curve with an observed swap is available yet.'
                    : partnerConfigStatusAvailable
                      ? verifiedPartnerTierCount + ' of 2 shared partner PoolConfigs are currently verified. Review live status before taking any action; never reinitialize an existing config.'
                      : error
                        ? 'Live status could not be checked. WELP will not label a partner config uninitialized when RPC status is unavailable.'
                        : 'Waiting for live Solana status. No partner setup transaction is prepared from this homepage.'}
              </span>
            </div>
          </div>
        )}
      </section>
      ) : null}

      <section className="wl-toolbar">
        <label>
          <Search size={16} />
          <input
            type="search"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setDirectoryPage(1); }}
            aria-label="Search by token name, ticker, token address, creator or pool"
            autoComplete="off"
            placeholder={directory ? 'Name, ticker, token address or creator' : 'Name, ticker, token address, creator or pool'}
          />
        </label>
        <div className="wl-feed-freshness" role="status" aria-live="polite">
          <span className={error ? 'stale' : 'fresh'} aria-hidden="true" />
          <span>{error ? 'Showing last verified data' : loading ? 'Checking live pool data' : 'Live pool data'}</span>
          {refreshedAt ? <span>Updated {refreshedAt}</span> : null}
          {feed?.total !== undefined ? <span>{feed.total.toLocaleString()} pools scanned</span> : null}
        </div>
        {!directory ? <div className="wl-home-tools">
          <button type="button" className="wl-share-view" onClick={() => { void copyDirectoryLink(); }}><Copy size={14} />{shareCopied ? 'Link copied' : shareFailed ? 'Copy blocked' : 'Share search'}</button>
          <button type="button" className="wl-share-view" aria-pressed={savedOnly} onClick={() => setSavedOnly((value) => !value)}>{savedOnly ? 'Showing saved' : `Saved coins (${savedMints.length})`}</button>
          {priceAlerts.length && notificationState !== 'enabled' ? <button type="button" className="wl-share-view" onClick={() => { void enablePriceNotifications(); }}><Bell size={14} />{notificationState === 'blocked' ? 'Try notifications again' : 'Enable notifications'}</button> : null}
          <button type="button" className="wl-share-view" onClick={exportSavedCoins} disabled={!allPools.some((pool) => savedMints.includes(pool.baseMint))}><Download size={14} />Export CSV</button>
        </div> : null}
      </section>

      {alertNotice ? <div className="wl-price-alert-notice" role="status" aria-live="polite">
        <BellRing size={15} /> <span>{alertNotice}</span>
        <button type="button" aria-label="Dismiss price alert message" onClick={() => setAlertNotice('')}>Dismiss</button>
      </div> : null}

      {directory ? (
        <section className="wl-directory-controls" aria-label="Coin directory filters and sorting">
          <div className="wl-directory-tabs" role="group" aria-label="Filter coins">
            {([
              ['all', 'All coins'],
              ['live', 'Live bonding curve'],
              ['near-graduation', 'About to graduate'],
              ['graduated', 'Graduated (DAMM v2)'],
              ['has-swaps', 'Pools with swaps'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={directoryFilter === value}
                className={directoryFilter === value ? 'active' : ''}
                onClick={() => { setDirectoryFilter(value); setDirectoryPage(1); }}>{label}</button>
            ))}
          </div>
          <label className="wl-directory-sort">
            <span>Sort</span>
            <select value={directorySort} onChange={(event) => { setDirectorySort(event.target.value as LaunchpadDirectorySort); setDirectoryPage(1); }}>
              <option value="newest">Newest first</option>
              <option value="market-cap">Highest market cap (FDV)</option>
              <option value="graduation">Closest to graduation</option>
            </select>
          </label>
          <button type="button" className="wl-share-view" onClick={() => { void copyDirectoryLink(); }}>
            <Copy size={14} /> {shareCopied ? 'Link copied' : shareFailed ? 'Copy blocked by browser' : 'Copy view link'}
          </button>
          <button type="button" className="wl-share-view" aria-pressed={savedOnly} onClick={() => { setSavedOnly((value) => !value); setDirectoryPage(1); }}>
            {savedOnly ? 'Showing saved' : `Saved coins (${savedMints.length})`}
          </button>
          <span className="wl-price-alert-count"><Bell size={13} /> {priceAlerts.length} price alerts</span>
          {priceAlerts.length && notificationState !== 'enabled' ? <button type="button" className="wl-share-view" onClick={() => { void enablePriceNotifications(); }}><Bell size={14} />{notificationState === 'blocked' ? 'Try notifications again' : 'Enable notifications'}</button> : null}
          <button type="button" className="wl-share-view" onClick={exportSavedCoins} disabled={!allPools.some((pool) => savedMints.includes(pool.baseMint))}>
            <Download size={14} /> Export saved CSV
          </button>
        </section>
      ) : null}

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed && (feed.truncated || (feed.scanErrors?.length ?? 0) > 0) ? (
        <div className="wl-feed-partial" role="status">
          <ShieldCheck size={16} />
          <span>{feed.truncated
            ? 'This directory is partial: the live scan reached its safety limit.'
            : 'This directory may be incomplete: some live pool scans could not be verified.'}
            {feed.scanErrors?.length ? ` ${feed.scanErrors.length} scan${feed.scanErrors.length === 1 ? '' : 's'} need retry.` : ''}
          </span>
        </div>
      ) : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice">
          <ShieldCheck size={18} />
          <div>
            <strong>Live pool discovery is unavailable</strong>
            <p>
              WELP could not verify a usable on-chain PoolConfig through the current RPC request. Refresh after the RPC service recovers; no sample coins are shown.
            </p>
          </div>
        </div>
      ) : null}

      {directory ? (
        <section className="wl-directory-results" aria-label="Launched coins">
          {comparedPools.length > 0 ? (
            <section className="wl-coin-compare" aria-label="Selected coin comparison">
              <strong>Compare selected coins</strong>
              <div className="wl-coin-compare-grid">
                {comparedPools.map((pool) => <article key={pool.baseMint}>
                  <b>{pool.tokenSymbol ? '$' + pool.tokenSymbol : shortAddress(pool.baseMint)}</b>
                  <span>FDV {usd(pool.fdvUsd)}</span>
                  <span>Reserve {sol(pool.quoteReserveSol)}</span>
                  <span>{pool.migrated ? 'DAMM v2' : `${pool.progressPercent}% to graduation`}</span>
                  <button type="button" onClick={() => setCompareMints((items) => items.filter((mint) => mint !== pool.baseMint))}>Remove</button>
                </article>)}
              </div>
            </section>
          ) : null}
          {visibleDirectoryPools.length ? visibleDirectoryPools.map((pool) => (
            <div className="wl-directory-card-wrap" key={pool.baseMint}>
              <label className="wl-compare-check"><input type="checkbox" checked={compareMints.includes(pool.baseMint)} disabled={!compareMints.includes(pool.baseMint) && compareMints.length >= 3} onChange={() => setCompareMints((items) => items.includes(pool.baseMint) ? items.filter((mint) => mint !== pool.baseMint) : [...items, pool.baseMint])} /> Compare</label>
              <PoolCard pool={pool} saved={savedMints.includes(pool.baseMint)} onToggleSaved={toggleSavedMint} alert={priceAlerts.find((item) => item.mint === pool.baseMint)} editingAlert={editingAlertMint === pool.baseMint} onEditAlert={setEditingAlertMint} onSaveAlert={savePriceAlert} onRemoveAlert={removePriceAlert} />
            </div>
          )) : (
            <div className="wl-empty-pools wl-directory-empty">
              <Activity size={20} />
              <strong>{loading ? 'Loading on-chain pools…' : 'No coins match this view'}</strong>
              <span>{feed?.state === 'not_configured'
                ? 'The directory will populate when RPC can verify the initialized PoolConfigs and their live pools.'
                : 'Try another search or filter. This directory does not insert demo coins.'}</span>
            </div>
          )}
        </section>
      ) : null}
      {directory && directoryPools.length > directoryPageSize ? (
        <nav className="wl-directory-pagination" aria-label="Coin directory pages">
          <span>Showing {(safeDirectoryPage - 1) * directoryPageSize + 1}–{Math.min(safeDirectoryPage * directoryPageSize, directoryPools.length)} of {directoryPools.length} matching coins</span>
          <div>
            <button type="button" onClick={() => setDirectoryPage(Math.max(1, safeDirectoryPage - 1))} disabled={safeDirectoryPage === 1}>Previous</button>
            <strong>Page {safeDirectoryPage} of {directoryPageCount}</strong>
            <button type="button" onClick={() => setDirectoryPage(Math.min(directoryPageCount, safeDirectoryPage + 1))} disabled={safeDirectoryPage === directoryPageCount}>Next</button>
          </div>
        </nav>
      ) : null}

      {stages ? (
      <>
      {comparedPools.length ? <section className="wl-coin-compare" aria-label="Selected coin comparison"><strong>Compare selected coins</strong><div className="wl-coin-compare-grid">{comparedPools.map((pool) => <article key={pool.baseMint}><b>{pool.tokenSymbol ? '$' + pool.tokenSymbol : shortAddress(pool.baseMint)}</b><span>FDV {usd(pool.fdvUsd)}</span><span>Reserve {sol(pool.quoteReserveSol)}</span><span>{pool.migrated ? 'DAMM v2' : `${pool.progressPercent}% to graduation`}</span><button type="button" onClick={() => setCompareMints((items) => items.filter((mint) => mint !== pool.baseMint))}>Remove</button></article>)}</div></section> : null}
      <section className="wl-pool-boards">
        <PoolColumn
          title="New creations"
          description="Active curves with less than 80% of the verified quote threshold."
          pools={matches.fresh}
         
          loading={loading}
          empty="New pools will appear here after the configured DBC account exists on-chain."
          tone="new"
          savedMints={savedMints} compareMints={compareMints} onToggleSaved={toggleSavedMint}
          onToggleCompare={(mint) => setCompareMints((items) => items.includes(mint) ? items.filter((item) => item !== mint) : items.length < 3 ? [...items, mint] : items)}
          priceAlerts={priceAlerts} editingAlertMint={editingAlertMint} onEditAlert={setEditingAlertMint} onSaveAlert={savePriceAlert} onRemoveAlert={removePriceAlert}
        />
        <PoolColumn
          title="About to graduate"
          description="Live curves at 80% or more of the quote-reserve migration threshold."
          pools={matches.graduating}
         
          loading={loading}
          empty="No active curves are currently within the graduation band."
          tone="graduating"
          savedMints={savedMints} compareMints={compareMints} onToggleSaved={toggleSavedMint}
          onToggleCompare={(mint) => setCompareMints((items) => items.includes(mint) ? items.filter((item) => item !== mint) : items.length < 3 ? [...items, mint] : items)}
          priceAlerts={priceAlerts} editingAlertMint={editingAlertMint} onEditAlert={setEditingAlertMint} onSaveAlert={savePriceAlert} onRemoveAlert={removePriceAlert}
        />
        <PoolColumn
          title="Graduated to DAMM v2"
          description="Pools whose on-chain DBC state reports migration complete."
          pools={matches.graduated}
         
          loading={loading}
          empty="No migrated pools under this config have been found."
          tone="graduated"
          savedMints={savedMints} compareMints={compareMints} onToggleSaved={toggleSavedMint}
          onToggleCompare={(mint) => setCompareMints((items) => items.includes(mint) ? items.filter((item) => item !== mint) : items.length < 3 ? [...items, mint] : items)}
          priceAlerts={priceAlerts} editingAlertMint={editingAlertMint} onEditAlert={setEditingAlertMint} onSaveAlert={savePriceAlert} onRemoveAlert={removePriceAlert}
        />
      </section>
      </>
      ) : null}


      <section className="wl-release-strip" aria-label="Wallet and launch safety notes">
        <div className="wl-release-card wl-release-wallet"><span className="wl-release-icon"><ShieldCheck size={18} aria-hidden="true" /></span><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div className="wl-release-card wl-release-countdown"><span className="wl-release-icon"><Clock3 size={18} aria-hidden="true" /></span><span>Anti-sniper countdowns follow the verified PoolConfig activation schedule. Remaining periods and seconds are derived from current on-chain time or slot data.</span></div>
        <div className="wl-release-card wl-release-quickbuy"><span className="wl-release-icon"><Wallet size={18} aria-hidden="true" /></span><span>Getting started: connect a Solana wallet, launch with a live quote and wallet approval, then explore verified pools. Mainnet buys and sells work for verified, non-graduated DBC pools. Original creators can claim eligible DBC fees for verified non-graduated WELP pools; WELP partner claims remain limited to the approved admin pilot. DBC configs target DAMM v2 with a 50/50 permanent-lock allocation. Meteora keeper eligibility is unconfirmed for WELP’s custom WSOL thresholds; WELP manual migration submission and position-fee claims remain off until verified. <a href="/system-status">See platform status</a>.</span></div>
      </section>

      <footer className="wl-footer">
        <span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · cursor-paginated Helius RPC · full verified result set</span>
        <button type="button" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh
        </button>
      </footer>
    </main>
  );
}
