'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, RefreshCw } from 'lucide-react';
import './devnet-market.css';

type Candle = { time: number; open: number; high: number; low: number; close: number; volumeSol: number };
type Trade = { signature: string; timestamp: number; side: 'buy' | 'sell'; amountTokens: string; amountSol: string; priceSol: string };
type Detail = {
  network?: string;
  state?: string;
  error?: string;
  directoryComplete?: boolean;
  historyComplete?: boolean;
  unavailableTransactionReads?: number;
  updatedAt?: string;
  coin?: {
    tier: 'blitz' | 'titan';
    name: string;
    symbol: string;
    mint: string;
    poolAddress: string;
    configAddress: string;
    spotPriceSol: string | null;
    marketCapSol: string | null;
    quoteReserveSol: string;
    progressPercent: string;
    migrated: boolean;
    chartScope: 'live_dbc' | 'historical_dbc_before_graduation';
    explorerUrl: string;
  };
  candles?: Candle[];
  recentTrades?: Trade[];
};

function num(value: string | null | undefined, suffix = '') {
  if (value == null) return 'Unavailable';
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toLocaleString('en-US', { maximumFractionDigits: 10 }) + suffix : 'Unavailable';
}
function CandleChart({ candles }: { candles: Candle[] }) {
  const points = useMemo(() => {
    const rows = candles.filter((c) => [c.open, c.high, c.low, c.close].every(Number.isFinite) && c.high > 0 && c.low > 0).slice(-90);
    if (!rows.length) return [];
    const min = Math.min(...rows.map((r) => r.low));
    const max = Math.max(...rows.map((r) => r.high));
    const range = Math.max(max - min, max * 0.000001, 1e-18);
    return rows.map((r, i) => {
      const x = 30 + i * (740 / Math.max(1, rows.length - 1));
      const y = (v: number) => 254 - ((v - min) / range) * 220;
      return { ...r, x, yHigh: y(r.high), yLow: y(r.low), yOpen: y(r.open), yClose: y(r.close), rising: r.close >= r.open };
    });
  }, [candles]);

  if (!points.length) return <div className="wl-devnet-chart-empty">No parsed on-chain swaps were returned. WELP will not draw sample candles.</div>;
  return (
    <svg className="wl-devnet-candles" viewBox="0 0 800 280" role="img" aria-label="Solana Devnet one-minute candlestick chart">
      {[35, 90, 145, 200, 255].map((y) => <line key={y} x1="16" y1={y} x2="784" y2={y} stroke="#26352c" strokeDasharray="4 6" />)}
      {points.map((p) => (
        <g key={p.time}>
          <line x1={p.x} x2={p.x} y1={p.yHigh} y2={p.yLow} stroke={p.rising ? '#9bd85b' : '#ed8b83'} strokeWidth="1.5" />
          <rect x={p.x - 3.4} y={Math.min(p.yOpen, p.yClose)} width="6.8" height={Math.max(2, Math.abs(p.yClose - p.yOpen))} rx="1" fill={p.rising ? '#9bd85b' : '#ed8b83'} />
        </g>
      ))}
    </svg>
  );
}

export function DevnetTokenChart({ mint }: { mint: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/devnet/pools/' + encodeURIComponent(mint), { cache: 'no-store' });
      const body = await response.json() as Detail;
      if (!response.ok) throw new Error(body.error || 'Devnet coin chart is unavailable.');
      if (body.network !== 'devnet' || body.coin?.mint !== mint) throw new Error('Devnet chart returned a network or mint mismatch.');
      setDetail(body);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read Devnet coin telemetry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mint]);

  useEffect(() => {
    const first = window.setTimeout(() => { void refresh(); }, 0);
    const interval = window.setInterval(() => { void refresh(); }, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(interval); };
  }, [refresh]);

  async function copyMint() {
    try { await navigator.clipboard.writeText(mint); setCopied(true); }
    catch { setCopied(false); }
  }

  const coin = detail?.coin;
  const candles = detail?.candles ?? [];
  const trades = detail?.recentTrades ?? [];

  return (
    <main className="wl-devnet-market">
      <div className="wl-devnet-back"><Link href="/devnet/coins"><ArrowLeft size={14} /> Devnet coins</Link><span>DEVNET · TEST ONLY</span></div>
      {error ? (
        <div className="wl-devnet-error" role="alert">
          {error}
          {detail?.coin
            ? <p>Showing the last verified Devnet chart read. No new trades or candles have been inferred from this failed refresh.</p>
            : <p>The chart remains unavailable until the certified Devnet pool can be verified.</p>}
        </div>
      ) : null}
      {loading && !coin ? <div className="wl-devnet-empty"><RefreshCw size={18} className="is-spinning" /> Reading Devnet mint, pool and swap history…</div> : null}
      {coin ? (
        <>
          <header className="wl-devnet-chart-heading">
            <div>
              <span className="wl-devnet-kicker"><i /> SOLANA DEVNET · {coin.tier.toUpperCase()} TEST COIN</span>
              <h1>{coin.name} <small>${coin.symbol}</small></h1>
              <p>All balances, pool state and swap candles on this page are read from Solana Devnet. This is a test asset, not a Mainnet listing.</p>
            </div>
            <div className="wl-devnet-heading-actions">
              <button type="button" onClick={() => void copyMint()}><Copy size={14} /> {copied ? 'Copied' : 'Copy mint'}</button>
              <a href={'https://explorer.solana.com/address/' + encodeURIComponent(coin.mint) + '?cluster=devnet'} target="_blank" rel="noreferrer">Devnet Explorer <ArrowUpRight size={14} /></a>
            </div>
          </header>

          <section className="wl-devnet-warning">
            <strong>DEVNET · TEST TOKENS · NO MAINNET VALUE</strong>
            <span>Use a wallet switched to Solana Devnet. Do not use Mainnet SOL or send funds to a Devnet address.</span>
          </section>

          <section className="wl-devnet-detail-stats">
            <div><small>{coin.migrated ? 'LAST DBC PRICE' : 'DBC SPOT PRICE'}</small><strong>{num(coin.spotPriceSol, ' SOL')}</strong></div>
            <div><small>DBC QUOTE RESERVE</small><strong>{num(coin.quoteReserveSol, ' SOL')}</strong></div>
            <div><small>CURVE PROGRESS</small><strong>{coin.migrated ? 'Graduated' : coin.progressPercent + '%'}</strong></div>
            <div><small>ONE-MINUTE CANDLES</small><strong>{candles.length}</strong></div>
          </section>

          {coin.migrated ? (
            <div className="wl-devnet-partial">
              <strong>Graduated coin — historical DBC chart only.</strong> This coin&apos;s Blitz DBC pool has migrated to DAMM v2. These candles stop at the DBC graduation point; post-graduation DAMM v2 trading history is not included in this chart yet.
            </div>
          ) : null}

          {!detail?.directoryComplete ? (
            <div className="wl-devnet-partial" role="status">This coin was verified, but one Devnet tier could not be refreshed. The coin identity remains certification-checked; some directory fields may be temporarily stale.</div>
          ) : null}
          {!detail?.historyComplete ? (
            <div className="wl-devnet-partial" role="status">Some Devnet transaction reads were unavailable ({detail?.unavailableTransactionReads ?? 0}). These candles use only transactions successfully read from Devnet and may be incomplete. No prices or trades are filled in.</div>
          ) : null}
          <section className="wl-devnet-chart-panel">
            <div className="wl-devnet-chart-panel-head">
              <div><span>ON-CHAIN TRADE HISTORY</span><h2>Price chart · 1 minute</h2></div>
              <span>{refreshing ? 'Refreshing…' : detail?.updatedAt ? 'Updated ' + new Date(detail.updatedAt).toLocaleTimeString() : 'RPC data'}</span>
            </div>
            <CandleChart candles={candles} />
            <div className="wl-devnet-chart-caption">
              <span>{candles.length} sourced candles · {trades.length} parsed swaps</span>
              <span>Pool-vault SPL token balance deltas · Devnet RPC</span>
            </div>
          </section>

          <section className="wl-devnet-detail-grid">
            <article className="wl-devnet-info-panel">
              <h2>Contract and pool addresses</h2>
              <span>Token mint</span><code>{coin.mint}</code>
              <span>DBC pool</span><code>{coin.poolAddress}</code>
              <span>PoolConfig</span><code>{coin.configAddress}</code>
              <a href={'https://explorer.solana.com/address/' + encodeURIComponent(coin.poolAddress) + '?cluster=devnet'} target="_blank" rel="noreferrer">Open DBC pool on Devnet Explorer <ArrowUpRight size={13} /></a>
            </article>
            <article className="wl-devnet-info-panel">
              <h2>Recent Devnet swaps</h2>
              {trades.length ? trades.slice(0, 15).map((trade) => (
                <div className="wl-devnet-trade-row" key={trade.signature}>
                  <b className={trade.side === 'buy' ? 'is-buy' : 'is-sell'}>{trade.side.toUpperCase()}</b>
                  <span>{trade.amountTokens} tokens</span>
                  <strong>{trade.amountSol} SOL</strong>
                  <a href={'https://explorer.solana.com/tx/' + encodeURIComponent(trade.signature) + '?cluster=devnet'} target="_blank" rel="noreferrer" aria-label="Open Devnet swap transaction"><ArrowUpRight size={13} /></a>
                </div>
              )) : <p>No parsed swaps are available yet.</p>}
            </article>
          </section>

          <p className="wl-devnet-disclaimer">Devnet coin pages are read-only. WELP&apos;s Mainnet trading routes are not used here and this page does not create quotes, ask for signatures or submit transactions.</p>
        </>
      ) : null}
    </main>
  );
}
