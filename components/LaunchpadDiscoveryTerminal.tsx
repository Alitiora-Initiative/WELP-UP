'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, Clock3, ExternalLink, RefreshCw, Search, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import './launchpad-terminal.css';

type Pool = {
  poolAddress: string;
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
  hasSwap: boolean;
  activationPoint: string;
  antiSniperActive: boolean;
  antiSniperSlotsRemaining: number;
  antiSniperSecondsEstimate: number;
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
  launchpadTargets?: { initialVirtualMarketCapSol?: string; graduationMarketCapSol?: string; migrationQuoteThresholdSol?: string };
  solUsd?: number | null;
  total?: number;
  truncated?: boolean;
  new?: Pool[];
  graduating?: Pool[];
  graduated?: Pool[];
  updatedAt?: string;
};

const QUICK_BUY_PRESETS = ['0.1', '0.25', '0.5', '1.0'] as const;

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
  return Number.isFinite(number) ? number.toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' SOL' : '—';
}

function PoolCard({ pool, buySize }: { pool: Pool; buySize: string }) {
  return (
    <article className="wl-pool-card">
      <div className="wl-pool-card-top">
        <div className="wl-pool-token-mark">{pool.tokenImage ? <Image src={pool.tokenImage} alt="" width={29} height={29} unoptimized /> : (pool.tokenSymbol?.slice(0, 1) || '◎')}</div>
        <div className="wl-pool-token-name">
          <strong>{pool.tokenName || shortAddress(pool.baseMint)}</strong>
          <small>{pool.tokenSymbol ? '
        </div>
        <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
          {pool.migrated ? 'DAMM v2' : 'DBC'}
        </span>
      </div>
      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label"><span>Quote reserve progress</span><strong>{pool.progressPercent}%</strong></div>
          <div className="wl-progress-track"><span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} /></div>
        </div>
      ) : null}
      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div><small>SUPPLY</small><b>{pool.supplyTokens ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'Unavailable'}</b></div>
      </div>
      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated ? <span className="wl-lock-note">LP lock verification pending</span> : pool.antiSniperActive ? <span className="wl-anti-sniper">Anti-sniper {pool.currentFeePercent ?? '—'} · {pool.antiSniperSlotsRemaining} slots (~{Math.ceil(pool.antiSniperSecondsEstimate)}s)</span> : <span>{pool.poolKind === 'virtual' ? 'Standard SPL curve · fee floor reached' : 'Transfer-hook curve · fee floor reached'}</span>}
      </div>
      <div className="wl-pool-card-actions">
        <Link href={'/token/' + pool.baseMint + '?buy=' + encodeURIComponent(buySize)} className="wl-pool-primary">
          Open trading room <ArrowUpRight size={13} />
        </Link>
        <a href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress)} target="_blank" rel="noreferrer" aria-label="View pool on Solscan">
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
  buySize,
  loading,
  empty,
  tone,
}: {
  title: string;
  description: string;
  pools: Pool[];
  buySize: string;
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div><span className="wl-column-kicker">{tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}</span><h2>{title}</h2><p>{description}</p></div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <PoolCard key={pool.poolAddress} pool={pool} buySize={buySize} />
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

export function LaunchpadDiscoveryTerminal() {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [buySize, setBuySize] = useState<string>('0.1');
  const [refreshedAt, setRefreshedAt] = useState('');

  const refresh = useCallback(async () => {
    try {
      const poolResponse = await fetch('/api/pools', { cache: 'no-store' });
      const poolData = await poolResponse.json() as PoolFeed;
      setFeed(poolData);
      setError(poolResponse.ok || poolData.state === 'not_configured' ? '' : (poolData.error || 'On-chain DBC pool data is unavailable.'));
      setRefreshedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return {
      fresh: feed?.new ?? [],
      graduating: feed?.graduating ?? [],
      graduated: feed?.graduated ?? [],
    };
    const filterPool = (pool: Pool) => {
      return pool.baseMint.toLowerCase().includes(term)
        || pool.creator.toLowerCase().includes(term)
        || pool.poolAddress.toLowerCase().includes(term)
        || pool.tokenSymbol?.toLowerCase().includes(term)
        || pool.tokenName?.toLowerCase().includes(term);
    };
    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [feed, query]);

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) => !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null);
    return candidates.sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);
  const solUsd = feed?.solUsd;
  const configured = Boolean(feed?.configAddress || feed?.launchpadConfig?.address);

  return (
    <main className="wl-launchpad">
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / MAINNET</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices, fee accrual and migration state are read directly from Solana RPC.</p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Create coin <ArrowUpRight size={15} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator rewards <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div><span>SOL / USD</span><strong>{solUsd ? '$' + solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</strong><small>Public DEX Screener SOL pairs</small></div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified against configured PoolConfig</small></div>
          <div><span>INITIAL VIRTUAL FDV</span><strong>{feed?.initialVirtualMarketCapSol ? feed.initialVirtualMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.initialVirtualMarketCapSol ?? '18') + ' SOL'}</strong><small>{feed?.initialVirtualMarketCapSol ? 'Verified from PoolConfig sqrt_start_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>GRADUATION FDV</span><strong>{feed?.graduationMarketCapSol ? feed.graduationMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.graduationMarketCapSol ?? '125') + ' SOL'}</strong><small>{feed?.graduationMarketCapSol ? 'Verified from PoolConfig migration_sqrt_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>MIGRATION THRESHOLD</span><strong>{feed?.migrationQuoteThresholdSol ? feed.migrationQuoteThresholdSol + ' SOL' : '~' + (feed?.launchpadTargets?.migrationQuoteThresholdSol ?? '35') + ' SOL'}</strong><small>Quote-reserve target, not market cap</small></div>
        </div>
      </section>

      <section className="wl-king-card">
        <div className="wl-king-label"><Sparkles size={14} /> KING OF THE HILL <span>LIVE CURVE LEADER</span></div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div><small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small><h2>{leader.tokenName || shortAddress(leader.baseMint)}</h2><p>{leader.tokenSymbol ? '</div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + pool.tokenSymbol : shortAddress(pool.baseMint)}</small>
        </div>
        <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
          {pool.migrated ? 'DAMM v2' : 'DBC'}
        </span>
      </div>
      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label"><span>Quote reserve progress</span><strong>{pool.progressPercent}%</strong></div>
          <div className="wl-progress-track"><span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} /></div>
        </div>
      ) : null}
      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div><small>SUPPLY</small><b>{pool.supplyTokens ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'Unavailable'}</b></div>
      </div>
      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated ? <span className="wl-lock-note">LP lock verification pending</span> : pool.antiSniperActive ? <span className="wl-anti-sniper">Anti-sniper {pool.currentFeePercent ?? '—'} · {pool.antiSniperSlotsRemaining} slots (~{Math.ceil(pool.antiSniperSecondsEstimate)}s)</span> : <span>{pool.poolKind === 'virtual' ? 'Standard SPL curve · fee floor reached' : 'Transfer-hook curve · fee floor reached'}</span>}
      </div>
      <div className="wl-pool-card-actions">
        <Link href={'/token/' + pool.baseMint + '?buy=' + encodeURIComponent(buySize)} className="wl-pool-primary">
          Open trading room <ArrowUpRight size={13} />
        </Link>
        <a href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress)} target="_blank" rel="noreferrer" aria-label="View pool on Solscan">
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
  assets,
  buySize,
  loading,
  empty,
  tone,
}: {
  title: string;
  description: string;
  pools: Pool[];
  assets: Map<string, MarketAsset>;
  buySize: string;
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div><span className="wl-column-kicker">{tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}</span><h2>{title}</h2><p>{description}</p></div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <PoolCard key={pool.poolAddress} pool={pool} asset={assets.get(pool.baseMint)} buySize={buySize} />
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

export function LaunchpadDiscoveryTerminal() {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [buySize, setBuySize] = useState<string>('0.1');
  const [refreshedAt, setRefreshedAt] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [poolResponse, marketResponse] = await Promise.all([
        fetch('/api/pools', { cache: 'no-store' }),
        fetch('/api/markets', { cache: 'no-store' }),
      ]);
      const [poolData, marketData] = await Promise.all([
        poolResponse.json() as Promise<PoolFeed>,
        marketResponse.json() as Promise<MarketFeed>,
      ]);
      setFeed(poolData);
      setAssets(Array.isArray(marketData.assets) ? marketData.assets : []);
      setError(poolResponse.ok || poolData.state === 'not_configured' ? '' : (poolData.error || 'On-chain DBC pool data is unavailable.'));
      setRefreshedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const assetMap = useMemo(() => new Map(assets.map((asset) => [asset.mint, asset])), [assets]);
  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return {
      fresh: feed?.new ?? [],
      graduating: feed?.graduating ?? [],
      graduated: feed?.graduated ?? [],
    };
    const filterPool = (pool: Pool) => {
      const asset = assetMap.get(pool.baseMint);
      return pool.baseMint.toLowerCase().includes(term)
        || pool.creator.toLowerCase().includes(term)
        || pool.poolAddress.toLowerCase().includes(term)
        || asset?.symbol?.toLowerCase().includes(term)
        || asset?.name?.toLowerCase().includes(term);
    };
    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [assetMap, feed, query]);

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) => !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null);
    return candidates.sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);
  const solUsd = feed?.solUsd;
  const configured = Boolean(feed?.configAddress || feed?.launchpadConfig?.address);

  return (
    <main className="wl-launchpad">
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / MAINNET</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices, fee accrual and migration state are read directly from Solana RPC.</p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Create coin <ArrowUpRight size={15} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator rewards <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div><span>SOL / USD</span><strong>{solUsd ? '$' + solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</strong><small>Jupiter live price feed</small></div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified against configured PoolConfig</small></div>
          <div><span>INITIAL VIRTUAL FDV</span><strong>{feed?.initialVirtualMarketCapSol ? feed.initialVirtualMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.initialVirtualMarketCapSol ?? '18') + ' SOL'}</strong><small>{feed?.initialVirtualMarketCapSol ? 'Verified from PoolConfig sqrt_start_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>GRADUATION FDV</span><strong>{feed?.graduationMarketCapSol ? feed.graduationMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.graduationMarketCapSol ?? '125') + ' SOL'}</strong><small>{feed?.graduationMarketCapSol ? 'Verified from PoolConfig migration_sqrt_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>MIGRATION THRESHOLD</span><strong>{feed?.migrationQuoteThresholdSol ? feed.migrationQuoteThresholdSol + ' SOL' : '~' + (feed?.launchpadTargets?.migrationQuoteThresholdSol ?? '35') + ' SOL'}</strong><small>Quote-reserve target, not market cap</small></div>
        </div>
      </section>

      <section className="wl-king-card">
        <div className="wl-king-label"><Sparkles size={14} /> KING OF THE HILL <span>LIVE CURVE LEADER</span></div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div><small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small><h2>{assetMap.get(leader.baseMint)?.name || shortAddress(leader.baseMint)}</h2><p>{assetMap.get(leader.baseMint)?.symbol ? '$' + assetMap.get(leader.baseMint)?.symbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} assets={assetMap} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + leader.tokenSymbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} assets={assetMap} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + pool.tokenSymbol : shortAddress(pool.baseMint)}</small>
        </div>
        <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
          {pool.migrated ? 'DAMM v2' : 'DBC'}
        </span>
      </div>
      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label"><span>Quote reserve progress</span><strong>{pool.progressPercent}%</strong></div>
          <div className="wl-progress-track"><span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} /></div>
        </div>
      ) : null}
      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div><small>SUPPLY</small><b>{pool.supplyTokens ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'Unavailable'}</b></div>
      </div>
      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated ? <span className="wl-lock-note">LP lock verification pending</span> : pool.antiSniperActive ? <span className="wl-anti-sniper">Anti-sniper {pool.currentFeePercent ?? '—'} · {pool.antiSniperSlotsRemaining} slots (~{Math.ceil(pool.antiSniperSecondsEstimate)}s)</span> : <span>{pool.poolKind === 'virtual' ? 'Standard SPL curve · fee floor reached' : 'Transfer-hook curve · fee floor reached'}</span>}
      </div>
      <div className="wl-pool-card-actions">
        <Link href={'/token/' + pool.baseMint + '?buy=' + encodeURIComponent(buySize)} className="wl-pool-primary">
          Open trading room <ArrowUpRight size={13} />
        </Link>
        <a href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress)} target="_blank" rel="noreferrer" aria-label="View pool on Solscan">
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
  assets,
  buySize,
  loading,
  empty,
  tone,
}: {
  title: string;
  description: string;
  pools: Pool[];
  assets: Map<string, MarketAsset>;
  buySize: string;
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div><span className="wl-column-kicker">{tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}</span><h2>{title}</h2><p>{description}</p></div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <PoolCard key={pool.poolAddress} pool={pool} asset={assets.get(pool.baseMint)} buySize={buySize} />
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

export function LaunchpadDiscoveryTerminal() {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [buySize, setBuySize] = useState<string>('0.1');
  const [refreshedAt, setRefreshedAt] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [poolResponse, marketResponse] = await Promise.all([
        fetch('/api/pools', { cache: 'no-store' }),
        fetch('/api/markets', { cache: 'no-store' }),
      ]);
      const [poolData, marketData] = await Promise.all([
        poolResponse.json() as Promise<PoolFeed>,
        marketResponse.json() as Promise<MarketFeed>,
      ]);
      setFeed(poolData);
      setAssets(Array.isArray(marketData.assets) ? marketData.assets : []);
      setError(poolResponse.ok || poolData.state === 'not_configured' ? '' : (poolData.error || 'On-chain DBC pool data is unavailable.'));
      setRefreshedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const assetMap = useMemo(() => new Map(assets.map((asset) => [asset.mint, asset])), [assets]);
  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return {
      fresh: feed?.new ?? [],
      graduating: feed?.graduating ?? [],
      graduated: feed?.graduated ?? [],
    };
    const filterPool = (pool: Pool) => {
      const asset = assetMap.get(pool.baseMint);
      return pool.baseMint.toLowerCase().includes(term)
        || pool.creator.toLowerCase().includes(term)
        || pool.poolAddress.toLowerCase().includes(term)
        || asset?.symbol?.toLowerCase().includes(term)
        || asset?.name?.toLowerCase().includes(term);
    };
    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [assetMap, feed, query]);

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) => !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null);
    return candidates.sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);
  const solUsd = feed?.solUsd;
  const configured = Boolean(feed?.configAddress || feed?.launchpadConfig?.address);

  return (
    <main className="wl-launchpad">
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / MAINNET</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices, fee accrual and migration state are read directly from Solana RPC.</p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Create coin <ArrowUpRight size={15} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator rewards <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div><span>SOL / USD</span><strong>{solUsd ? '$' + solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</strong><small>Jupiter live price feed</small></div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified against configured PoolConfig</small></div>
          <div><span>INITIAL VIRTUAL FDV</span><strong>{feed?.initialVirtualMarketCapSol ? feed.initialVirtualMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.initialVirtualMarketCapSol ?? '18') + ' SOL'}</strong><small>{feed?.initialVirtualMarketCapSol ? 'Verified from PoolConfig sqrt_start_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>GRADUATION FDV</span><strong>{feed?.graduationMarketCapSol ? feed.graduationMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.graduationMarketCapSol ?? '125') + ' SOL'}</strong><small>{feed?.graduationMarketCapSol ? 'Verified from PoolConfig migration_sqrt_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>MIGRATION THRESHOLD</span><strong>{feed?.migrationQuoteThresholdSol ? feed.migrationQuoteThresholdSol + ' SOL' : '~' + (feed?.launchpadTargets?.migrationQuoteThresholdSol ?? '35') + ' SOL'}</strong><small>Quote-reserve target, not market cap</small></div>
        </div>
      </section>

      <section className="wl-king-card">
        <div className="wl-king-label"><Sparkles size={14} /> KING OF THE HILL <span>LIVE CURVE LEADER</span></div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div><small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small><h2>{assetMap.get(leader.baseMint)?.name || shortAddress(leader.baseMint)}</h2><p>{assetMap.get(leader.baseMint)?.symbol ? '$' + assetMap.get(leader.baseMint)?.symbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} assets={assetMap} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + leader.tokenSymbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + pool.tokenSymbol : shortAddress(pool.baseMint)}</small>
        </div>
        <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
          {pool.migrated ? 'DAMM v2' : 'DBC'}
        </span>
      </div>
      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label"><span>Quote reserve progress</span><strong>{pool.progressPercent}%</strong></div>
          <div className="wl-progress-track"><span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} /></div>
        </div>
      ) : null}
      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div><small>SUPPLY</small><b>{pool.supplyTokens ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'Unavailable'}</b></div>
      </div>
      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated ? <span className="wl-lock-note">LP lock verification pending</span> : pool.antiSniperActive ? <span className="wl-anti-sniper">Anti-sniper {pool.currentFeePercent ?? '—'} · {pool.antiSniperSlotsRemaining} slots (~{Math.ceil(pool.antiSniperSecondsEstimate)}s)</span> : <span>{pool.poolKind === 'virtual' ? 'Standard SPL curve · fee floor reached' : 'Transfer-hook curve · fee floor reached'}</span>}
      </div>
      <div className="wl-pool-card-actions">
        <Link href={'/token/' + pool.baseMint + '?buy=' + encodeURIComponent(buySize)} className="wl-pool-primary">
          Open trading room <ArrowUpRight size={13} />
        </Link>
        <a href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress)} target="_blank" rel="noreferrer" aria-label="View pool on Solscan">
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
  assets,
  buySize,
  loading,
  empty,
  tone,
}: {
  title: string;
  description: string;
  pools: Pool[];
  assets: Map<string, MarketAsset>;
  buySize: string;
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div><span className="wl-column-kicker">{tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}</span><h2>{title}</h2><p>{description}</p></div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <PoolCard key={pool.poolAddress} pool={pool} asset={assets.get(pool.baseMint)} buySize={buySize} />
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

export function LaunchpadDiscoveryTerminal() {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [buySize, setBuySize] = useState<string>('0.1');
  const [refreshedAt, setRefreshedAt] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [poolResponse, marketResponse] = await Promise.all([
        fetch('/api/pools', { cache: 'no-store' }),
        fetch('/api/markets', { cache: 'no-store' }),
      ]);
      const [poolData, marketData] = await Promise.all([
        poolResponse.json() as Promise<PoolFeed>,
        marketResponse.json() as Promise<MarketFeed>,
      ]);
      setFeed(poolData);
      setAssets(Array.isArray(marketData.assets) ? marketData.assets : []);
      setError(poolResponse.ok || poolData.state === 'not_configured' ? '' : (poolData.error || 'On-chain DBC pool data is unavailable.'));
      setRefreshedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const assetMap = useMemo(() => new Map(assets.map((asset) => [asset.mint, asset])), [assets]);
  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return {
      fresh: feed?.new ?? [],
      graduating: feed?.graduating ?? [],
      graduated: feed?.graduated ?? [],
    };
    const filterPool = (pool: Pool) => {
      const asset = assetMap.get(pool.baseMint);
      return pool.baseMint.toLowerCase().includes(term)
        || pool.creator.toLowerCase().includes(term)
        || pool.poolAddress.toLowerCase().includes(term)
        || asset?.symbol?.toLowerCase().includes(term)
        || asset?.name?.toLowerCase().includes(term);
    };
    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [assetMap, feed, query]);

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) => !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null);
    return candidates.sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);
  const solUsd = feed?.solUsd;
  const configured = Boolean(feed?.configAddress || feed?.launchpadConfig?.address);

  return (
    <main className="wl-launchpad">
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / MAINNET</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices, fee accrual and migration state are read directly from Solana RPC.</p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Create coin <ArrowUpRight size={15} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator rewards <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div><span>SOL / USD</span><strong>{solUsd ? '$' + solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</strong><small>Jupiter live price feed</small></div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified against configured PoolConfig</small></div>
          <div><span>INITIAL VIRTUAL FDV</span><strong>{feed?.initialVirtualMarketCapSol ? feed.initialVirtualMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.initialVirtualMarketCapSol ?? '18') + ' SOL'}</strong><small>{feed?.initialVirtualMarketCapSol ? 'Verified from PoolConfig sqrt_start_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>GRADUATION FDV</span><strong>{feed?.graduationMarketCapSol ? feed.graduationMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.graduationMarketCapSol ?? '125') + ' SOL'}</strong><small>{feed?.graduationMarketCapSol ? 'Verified from PoolConfig migration_sqrt_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>MIGRATION THRESHOLD</span><strong>{feed?.migrationQuoteThresholdSol ? feed.migrationQuoteThresholdSol + ' SOL' : '~' + (feed?.launchpadTargets?.migrationQuoteThresholdSol ?? '35') + ' SOL'}</strong><small>Quote-reserve target, not market cap</small></div>
        </div>
      </section>

      <section className="wl-king-card">
        <div className="wl-king-label"><Sparkles size={14} /> KING OF THE HILL <span>LIVE CURVE LEADER</span></div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div><small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small><h2>{assetMap.get(leader.baseMint)?.name || shortAddress(leader.baseMint)}</h2><p>{assetMap.get(leader.baseMint)?.symbol ? '$' + assetMap.get(leader.baseMint)?.symbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} assets={assetMap} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + leader.tokenSymbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} assets={assetMap} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
 + pool.tokenSymbol : shortAddress(pool.baseMint)}</small>
        </div>
        <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
          {pool.migrated ? 'DAMM v2' : 'DBC'}
        </span>
      </div>
      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label"><span>Quote reserve progress</span><strong>{pool.progressPercent}%</strong></div>
          <div className="wl-progress-track"><span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} /></div>
        </div>
      ) : null}
      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div><small>SUPPLY</small><b>{pool.supplyTokens ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'Unavailable'}</b></div>
      </div>
      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated ? <span className="wl-lock-note">LP lock verification pending</span> : pool.antiSniperActive ? <span className="wl-anti-sniper">Anti-sniper {pool.currentFeePercent ?? '—'} · {pool.antiSniperSlotsRemaining} slots (~{Math.ceil(pool.antiSniperSecondsEstimate)}s)</span> : <span>{pool.poolKind === 'virtual' ? 'Standard SPL curve · fee floor reached' : 'Transfer-hook curve · fee floor reached'}</span>}
      </div>
      <div className="wl-pool-card-actions">
        <Link href={'/token/' + pool.baseMint + '?buy=' + encodeURIComponent(buySize)} className="wl-pool-primary">
          Open trading room <ArrowUpRight size={13} />
        </Link>
        <a href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress)} target="_blank" rel="noreferrer" aria-label="View pool on Solscan">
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
  assets,
  buySize,
  loading,
  empty,
  tone,
}: {
  title: string;
  description: string;
  pools: Pool[];
  assets: Map<string, MarketAsset>;
  buySize: string;
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div><span className="wl-column-kicker">{tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}</span><h2>{title}</h2><p>{description}</p></div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <PoolCard key={pool.poolAddress} pool={pool} asset={assets.get(pool.baseMint)} buySize={buySize} />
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

export function LaunchpadDiscoveryTerminal() {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [assets, setAssets] = useState<MarketAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [buySize, setBuySize] = useState<string>('0.1');
  const [refreshedAt, setRefreshedAt] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [poolResponse, marketResponse] = await Promise.all([
        fetch('/api/pools', { cache: 'no-store' }),
        fetch('/api/markets', { cache: 'no-store' }),
      ]);
      const [poolData, marketData] = await Promise.all([
        poolResponse.json() as Promise<PoolFeed>,
        marketResponse.json() as Promise<MarketFeed>,
      ]);
      setFeed(poolData);
      setAssets(Array.isArray(marketData.assets) ? marketData.assets : []);
      setError(poolResponse.ok || poolData.state === 'not_configured' ? '' : (poolData.error || 'On-chain DBC pool data is unavailable.'));
      setRefreshedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    const visible = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const assetMap = useMemo(() => new Map(assets.map((asset) => [asset.mint, asset])), [assets]);
  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return {
      fresh: feed?.new ?? [],
      graduating: feed?.graduating ?? [],
      graduated: feed?.graduated ?? [],
    };
    const filterPool = (pool: Pool) => {
      const asset = assetMap.get(pool.baseMint);
      return pool.baseMint.toLowerCase().includes(term)
        || pool.creator.toLowerCase().includes(term)
        || pool.poolAddress.toLowerCase().includes(term)
        || asset?.symbol?.toLowerCase().includes(term)
        || asset?.name?.toLowerCase().includes(term);
    };
    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [assetMap, feed, query]);

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) => !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null);
    return candidates.sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);
  const solUsd = feed?.solUsd;
  const configured = Boolean(feed?.configAddress || feed?.launchpadConfig?.address);

  return (
    <main className="wl-launchpad">
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / MAINNET</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices, fee accrual and migration state are read directly from Solana RPC.</p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Create coin <ArrowUpRight size={15} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator rewards <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div><span>SOL / USD</span><strong>{solUsd ? '$' + solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—'}</strong><small>Jupiter live price feed</small></div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified against configured PoolConfig</small></div>
          <div><span>INITIAL VIRTUAL FDV</span><strong>{feed?.initialVirtualMarketCapSol ? feed.initialVirtualMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.initialVirtualMarketCapSol ?? '18') + ' SOL'}</strong><small>{feed?.initialVirtualMarketCapSol ? 'Verified from PoolConfig sqrt_start_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>GRADUATION FDV</span><strong>{feed?.graduationMarketCapSol ? feed.graduationMarketCapSol + ' SOL' : '~' + (feed?.launchpadTargets?.graduationMarketCapSol ?? '125') + ' SOL'}</strong><small>{feed?.graduationMarketCapSol ? 'Verified from PoolConfig migration_sqrt_price' : 'Requested target · not verified yet'}</small></div>
          <div><span>MIGRATION THRESHOLD</span><strong>{feed?.migrationQuoteThresholdSol ? feed.migrationQuoteThresholdSol + ' SOL' : '~' + (feed?.launchpadTargets?.migrationQuoteThresholdSol ?? '35') + ' SOL'}</strong><small>Quote-reserve target, not market cap</small></div>
        </div>
      </section>

      <section className="wl-king-card">
        <div className="wl-king-label"><Sparkles size={14} /> KING OF THE HILL <span>LIVE CURVE LEADER</span></div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div><small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small><h2>{assetMap.get(leader.baseMint)?.name || shortAddress(leader.baseMint)}</h2><p>{assetMap.get(leader.baseMint)?.symbol ? '$' + assetMap.get(leader.baseMint)?.symbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p></div>
              <div className="wl-king-progress"><strong>{leader.progressPercent}%</strong><span>migration progress</span></div>
            </div>
            <div className="wl-king-bottom"><span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span><Link href={'/token/' + leader.baseMint}>Open token <ArrowUpRight size={13} /></Link></div>
          </>
        ) : (
          <div className="wl-king-empty"><Activity size={18} /><div><strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong><span>{configured ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.' : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span></div></div>
        )}
      </section>

      <section className="wl-toolbar">
        <label><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token mint, symbol, creator or pool" /></label>
        <div className="wl-quickbuy">
          <span>QUICK-BUY SIZE</span>
          {QUICK_BUY_PRESETS.map((value) => (
            <button type="button" key={value} className={buySize === value ? 'active' : ''} onClick={() => setBuySize(value)}>{value} SOL</button>
          ))}
        </div>
      </section>

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice"><ShieldCheck size={18} /><div><strong>Launchpad discovery is waiting for its partner PoolConfig</strong><p>Live feeds are intentionally empty until the configured address is verified against the Meteora program owner, discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or pretend the protocol has been initialized.</p></div></div>
      ) : null}

      <section className="wl-pool-boards">
        <PoolColumn title="New creations" description="Active curves with less than 80% of the verified quote threshold." pools={matches.fresh} assets={assetMap} buySize={buySize} loading={loading} empty="New pools will appear here after the configured DBC account exists on-chain." tone="new" />
        <PoolColumn title="About to graduate" description="Live curves at 80% or more of the quote-reserve migration threshold." pools={matches.graduating} assets={assetMap} buySize={buySize} loading={loading} empty="No active curves are currently within the graduation band." tone="graduating" />
        <PoolColumn title="Graduated to DAMM v2" description="Pools whose on-chain DBC state reports migration complete." pools={matches.graduated} assets={assetMap} buySize={buySize} loading={loading} empty="No migrated pools under this config have been found." tone="graduated" />
      </section>

      <section className="wl-release-strip">
        <div><ShieldCheck size={16} /><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div><Clock3 size={16} /><span>Anti-sniper schedule values are read from the verified PoolConfig. A countdown is not shown until its activation mode and current slot are independently verified.</span></div>
        <div><Wallet size={16} /><span>Quick-buy sizes are handoff preferences only; Meteora transaction submission stays disabled until its SDK/dependency audit and Devnet lifecycle gates pass.</span></div>
      </section>

      <footer className="wl-footer"><span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span><button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh</button></footer>
    </main>
  );
}
