'use client';

import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, ArrowUpRight, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import './meteora-dbc.css';

type Config = {
  quoteMint: string;
  feeClaimer: string;
  migrationOption: number;
  tokenDecimals: number;
  fixedTokenSupplyFlag: number;
  creatorTradingFeePercentage: number;
  migrationQuoteThresholdRaw: string;
};

type Status = {
  ok: boolean;
  state?: string;
  error?: string;
  address?: string;
  migrationQuoteThreshold?: string;
  config?: Config;
  updatedAt: string;
  blockers: string[];
};

type Pool = {
  poolAddress: string;
  creator: string;
  baseMint: string;
  baseReserveTokens: string;
  quoteReserveSol: string;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  poolKind: 'virtual' | 'transfer-hook';
};

type Pools = {
  total?: number;
  truncated?: boolean;
  error?: string;
  active?: Pool[];
  nearGraduation?: Pool[];
  graduated?: Pool[];
};

function shortAddress(value: string) {
  return value.length > 15 ? `${value.slice(0, 7)}…${value.slice(-6)}` : value;
}

function solscan(kind: 'account' | 'token', value: string) {
  return `https://solscan.io/${kind}/${encodeURIComponent(value)}`;
}

function PoolCard({ pool }: { pool: Pool }) {
  return (
    <article className="dbc-pool-card">
      <header>
        <div className="dbc-token-avatar">{pool.migrated ? 'D' : 'M'}</div>
        <div className="dbc-token-id">
          <strong>{shortAddress(pool.baseMint)}</strong>
          <small>Creator {shortAddress(pool.creator)}</small>
        </div>
        <span className={pool.migrated ? 'dbc-state migrated' : 'dbc-state'}>{pool.migrated ? 'DAMM v2' : pool.poolKind === 'transfer-hook' ? 'DBC hook' : 'DBC curve'}</span>
      </header>
      {!pool.migrated && <div className="dbc-progress">
        <div><span>Curve progress</span><b>{pool.progressPercent}%</b></div>
        <div className="dbc-progress-rail"><span style={{ width: `${Math.min(100, pool.progressBps / 100)}%` }} /></div>
      </div>}
      <div className="dbc-metrics">
        <div><small>QUOTE RESERVE</small><b>{pool.quoteReserveSol} SOL</b></div>
        <div><small>BASE RESERVE</small><b>{pool.baseReserveTokens}</b></div>
      </div>
      <footer>
        <a href={solscan('account', pool.poolAddress)} target="_blank" rel="noreferrer">Pool account <ExternalLink size={12} /></a>
        <a href={solscan('token', pool.baseMint)} target="_blank" rel="noreferrer">Mint <ArrowUpRight size={12} /></a>
      </footer>
    </article>
  );
}

function PoolColumn({ title, hint, pools }: { title: string; hint: string; pools: Pool[] }) {
  return (
    <section className="dbc-column">
      <div className="dbc-column-head"><div><h3>{title}</h3><p>{hint}</p></div><span>{pools.length}</span></div>
      {pools.length
        ? <div className="dbc-card-list">{pools.map(pool => <PoolCard key={pool.poolAddress} pool={pool} />)}</div>
        : <div className="dbc-empty"><Activity size={17} /><strong>No matching pools</strong><p>There are no verified DBC account records in this group for the configured partner PoolConfig.</p></div>}
    </section>
  );
}

export function MeteoraDcbLaunchpad() {
  const [status, setStatus] = useState<Status | null>(null);
  const [pools, setPools] = useState<Pools | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const [statusResponse, poolsResponse] = await Promise.all([
        fetch('/api/meteora-dbc/status', { cache: 'no-store' }),
        fetch('/api/meteora-dbc/pools', { cache: 'no-store' }),
      ]);
      const [statusData, poolsData] = await Promise.all([statusResponse.json(), poolsResponse.json()]);
      setStatus(statusData as Status);
      setPools(poolsData as Pools);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Meteora account data could not be refreshed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 20_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const config = status?.config;
  return (
    <section className="dbc-console" aria-labelledby="dbc-heading">
      <div className="dbc-heading-row">
        <div>
          <span className="dbc-eyebrow"><i /> METEORA DYNAMIC BONDING CURVE</span>
          <h2 id="dbc-heading">Launch intelligence, on-chain.</h2>
          <p>Pool discovery reads Meteora DBC accounts directly from Solana RPC. No mock tokens, synthetic candles or estimated trading activity.</p>
        </div>
        <button className="dbc-refresh" type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>

      <div className="dbc-readonly-banner"><ShieldCheck size={15} /><b>READ-ONLY DISCOVERY</b><span>Token creation, trading, fee claims and migration are disabled.</span></div>

      <div className="dbc-config">
        <div className="dbc-config-title"><div><small>PARTNER CONFIGURATION</small><strong>{status?.ok ? 'PoolConfig account verified' : 'PoolConfig not verified'}</strong></div><span className={status?.ok ? 'verified' : ''}>{status?.ok ? 'ACCOUNT VALID' : (status?.state ?? 'CHECKING').replaceAll('_', ' ').toUpperCase()}</span></div>
        <div className="dbc-config-grid">
          <div><small>DBC CONFIG</small><b>{status?.address ? shortAddress(status.address) : 'Not configured'}</b></div>
          <div><small>QUOTE ASSET</small><b>{config?.quoteMint === 'So11111111111111111111111111111111111111112' ? 'WSOL' : config ? shortAddress(config.quoteMint) : '—'}</b></div>
          <div><small>GRADUATION THRESHOLD</small><b>{status?.migrationQuoteThreshold ? `${status.migrationQuoteThreshold} SOL` : '—'}</b></div>
          <div><small>MIGRATION DESTINATION</small><b>{config?.migrationOption === 1 ? 'Meteora DAMM v2' : 'Unverified'}</b></div>
          <div><small>SUPPLY POLICY</small><b>{config?.fixedTokenSupplyFlag === 1 ? `Fixed · ${config.tokenDecimals} decimals` : 'Unverified'}</b></div>
          <div><small>FEE CLAIMER</small><b>{config?.feeClaimer ? shortAddress(config.feeClaimer) : '—'}</b></div>
        </div>
        {config && <p className="dbc-config-note">Creator trading-fee percentage field: <b>{config.creatorTradingFeePercentage}%</b>. This is a raw config parameter, not a net-fee quote.</p>}
        {status?.error && <p className="dbc-warning">{status.error}</p>}
      </div>

      {!!status?.blockers?.length && <details className="dbc-gates">
        <summary><AlertTriangle size={14} /> Why DBC transactions are disabled</summary>
        <ul>{status.blockers.map(item => <li key={item}>{item}</li>)}</ul>
      </details>}
      {error && <p className="dbc-warning">{error}</p>}
      {pools?.error && status?.ok && <p className="dbc-warning">{pools.error}</p>}

      <div className="dbc-board">
        <PoolColumn title="Active curves" hint="Below 80% bonding progress" pools={pools?.active ?? []} />
        <PoolColumn title="Near graduation" hint="At least 80% bonding progress" pools={pools?.nearGraduation ?? []} />
        <PoolColumn title="Migrated" hint="DBC state reports migrated" pools={pools?.graduated ?? []} />
      </div>

      <div className="dbc-footer"><span>{typeof pools?.total === 'number' ? `${pools.total} matching on-chain account(s)` : loading ? 'Reading Solana RPC…' : 'Pool count unavailable'}</span><span>{pools?.truncated ? 'Showing first 250 accounts' : `Checked ${status?.updatedAt ? new Date(status.updatedAt).toLocaleTimeString() : '—'}`}</span></div>
      <p className="dbc-disclaimer">An account&apos;s migrated flag is not an independent proof of DAMM v2 liquidity quality or LP locking. Verify pool and mint details before acting.</p>
    </section>
  );
}
