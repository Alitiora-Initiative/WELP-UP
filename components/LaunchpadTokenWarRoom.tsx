'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CandlestickChart, Check, Clock3, Copy, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import './launchpad-war-room.css';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';

type Candle = { time: number; open: number; high: number; low: number; close: number; volumeSol: number };
type Trade = { signature: string; timestamp: number; side: 'buy' | 'sell'; amountTokens: string; amountSol: string; priceSol: string; feeLamports: string };
type Holder = { tokenAccount: string; owner: string | null; amountRaw: string; amountTokens: string };
type Detail = {
  state?: string;
  error?: string;
  pool?: {
    poolAddress: string;
    creator: string;
    baseMint: string;
    baseVault: string;
    quoteVault: string;
    migrated: boolean;
    migrationProgress: number;
    quoteReserveSol: string;
    baseReserveTokens: string;
    spotPriceSol: string | null;
    progressBps: number;
    progressPercent: string;
    activationPoint: string;
    antiSniperActive: boolean;
    antiSniperSlotsRemaining: number;
    antiSniperSecondsEstimate: number;
    currentFeePercent: string | null;
    hasSwap: boolean;
    creatorQuoteFeesSol: string;
    partnerQuoteFeesSol: string;
    protocolQuoteFeesSol: string;
    totalTradingQuoteFeesSol: string;
  };
  security?: {
    mintAuthority: string | null;
    freezeAuthority: string | null;
    mintRevoked: boolean | null;
    freezeRevoked: boolean | null;
    lpLock: string;
    note: string;
  };
  recentTrades?: Trade[];
  candles?: Candle[];
  topHolders?: Holder[];
  updatedAt?: string;
};

function short(value: string) {
  return value.length > 16 ? value.slice(0, 7) + '…' + value.slice(-6) : value;
}

function amount(value: string | undefined) {
  if (value === undefined) return '—';
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-US', { maximumFractionDigits: 6 }) : value;
}

function CandleChart({ candles }: { candles: Candle[] }) {
  const points = useMemo(() => {
    const rows = candles.filter((candle) =>
      [candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)
      && candle.high > 0 && candle.low > 0,
    ).slice(-70);
    if (!rows.length) return [];
    const min = Math.min(...rows.map((row) => row.low));
    const max = Math.max(...rows.map((row) => row.high));
    const range = Math.max(max - min, max * 0.000001, 1e-12);
    return rows.map((row, index) => {
      const x = 26 + index * (648 / Math.max(1, rows.length - 1));
      const y = (value: number) => 228 - ((value - min) / range) * 190;
      return {
        x,
        high: y(row.high),
        low: y(row.low),
        open: y(row.open),
        close: y(row.close),
        rising: row.close >= row.open,
        time: row.time,
      };
    });
  }, [candles]);

  if (!points.length) {
    return <div className="wl-chart-empty"><CandlestickChart size={21} /><strong>Awaiting First Trade</strong><span>No parsed swap transaction has been recorded for this pool yet. This is an empty on-chain history state, not demo chart data.</span></div>;
  }

  return (
    <svg className="wl-candle-chart" viewBox="0 0 700 260" role="img" aria-label="Real DBC swap history candlestick chart">
      {[40, 85, 130, 175, 220].map((y) => <line key={y} x1="20" y1={y} x2="680" y2={y} stroke="#27332b" strokeDasharray="3 5" />)}
      {points.map((point) => (
        <g key={point.time}>
          <line x1={point.x} x2={point.x} y1={point.high} y2={point.low} stroke={point.rising ? '#a8d75b' : '#e7857b'} strokeWidth="1.4" />
          <rect x={point.x - 3.2} y={Math.min(point.open, point.close)} width="6.4" height={Math.max(2, Math.abs(point.close - point.open))} rx="1" fill={point.rising ? '#a8d75b' : '#e7857b'} />
        </g>
      ))}
    </svg>
  );
}

function auditState(value: boolean | null | undefined) {
  return value === true ? 'Verified revoked' : value === false ? 'Authority active' : 'Unknown';
}

export function LaunchpadTokenWarRoom({ mint, initialBuy }: { mint: string; initialBuy: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [buySize, setBuySize] = useState(initialBuy);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyMint() {
    try {
      await navigator.clipboard.writeText(mint);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  const solscanCluster = ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '';

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/pools/' + encodeURIComponent(mint), { cache: 'no-store' });
      const data = await response.json() as Detail;
      setDetail(data);
      setError(response.ok ? '' : (data.error || 'Pool telemetry is unavailable.'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read pool telemetry.');
    } finally {
      setLoading(false);
    }
  }, [mint]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    const interval = window.setInterval(() => { void refresh(); }, 15_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [refresh]);

  const pool = detail?.pool;
  const security = detail?.security;
  const trades = detail?.recentTrades ?? [];
  const candles = detail?.candles ?? [];
  const migrated = Boolean(pool?.migrated);

  return (
    <main className="wl-war-room">
      <div className="wl-war-back"><Link href="/"><ArrowLeft size={14} /> Back to live launchpad</Link><span>{migrated ? 'MIGRATED / DAMM v2' : 'VIRTUAL CURVE / DBC'}</span></div>
      <section className="wl-war-hero">
        <div><div className="wl-war-eyebrow">TOKEN WAR ROOM / ON-CHAIN DATA</div><h1>{short(mint)}</h1><p>Pool and mint state are read from Helius RPC. Every balance, reserve, trade and authority status is derived from chain data.</p></div>
        <a href={'https://solscan.io/token/' + encodeURIComponent(mint) + solscanCluster} target="_blank" rel="noreferrer" className="wl-war-explorer">View on Solscan <ExternalLink size={13} /></a>
      </section>

      <section className="wl-war-ca" aria-label="Token contract address">
        <div><span>CONTRACT ADDRESS · {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span><code title={mint}>{mint}</code></div>
        <button type="button" onClick={() => void copyMint()} aria-live="polite">
          {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy CA'}
        </button>
      </section>

      {error ? <div className="wl-war-error" role="alert">{error}</div> : null}
      {pool ? (
        <>
          <section className="wl-war-kpis">
            <div><small>SPOT PRICE</small><strong>{pool.spotPriceSol ? amount(pool.spotPriceSol) + ' SOL' : 'Unavailable'}</strong></div>
            <div><small>QUOTE RESERVE</small><strong>{amount(pool.quoteReserveSol)} SOL</strong></div>
            <div><small>BASE RESERVE</small><strong>{amount(pool.baseReserveTokens)}</strong></div>
            <div><small>MIGRATION PROGRESS</small><strong>{pool.migrated ? 'Migrated' : pool.progressPercent + '%'}</strong></div>
          </section>
          <section className="wl-war-main-grid">
            <div className="wl-war-panel wl-chart-panel">
              <div className="wl-war-panel-head"><div><span>LIVE TRADE HISTORY</span><h2>Price action</h2></div><span className="wl-onchain-tag"><i /> RPC VERIFIED</span></div>
              <CandleChart candles={candles} />
              <div className="wl-chart-foot"><span>1-minute candles · {trades.length} parsed recent swaps</span><span>Source: pool vault token balance deltas</span></div>
            </div>
            <aside className="wl-war-panel wl-swap-panel">
              <div className="wl-war-panel-head"><div><span>TRADE TERMINAL</span><h2>{migrated ? 'DAMM v2 route' : 'DBC curve route'}</h2></div><Wallet size={17} /></div>
              <div className="wl-side-toggle"><button type="button" className={side === 'buy' ? 'active' : ''} onClick={() => setSide('buy')}>Buy</button><button type="button" className={side === 'sell' ? 'active' : ''} onClick={() => setSide('sell')}>Sell</button></div>
              <label className="wl-trade-amount"><span>{side === 'buy' ? 'Spend SOL' : 'Token amount'}</span><input value={buySize} onChange={(event) => setBuySize(event.target.value)} inputMode="decimal" /></label>
              <div className="wl-trade-meta"><span>Quote mode</span><b>{migrated ? 'DAMM v2 / Jupiter routing required' : 'Meteora DBC quote required'}</b></div>
              <button type="button" className="wl-trade-disabled" disabled>{side === 'buy' ? 'Buy disabled' : 'Sell disabled'} <LockKeyhole size={14} /></button>
              <p className="wl-trade-reason">The SDK transaction dependency set has unresolved production security findings and the full Devnet lifecycle has not been certified. No transaction is signed or submitted by this screen.</p>
            </aside>
          </section>

          {!migrated && pool.antiSniperActive ? <section className="wl-anti-sniper-banner"><Clock3 size={16} /><div><strong>Anti-sniper fee window active</strong><span>Current scheduled fee: {pool.currentFeePercent ?? '—'}% · {pool.antiSniperSlotsRemaining} slots remain (approximately {Math.ceil(pool.antiSniperSecondsEstimate)} seconds at 0.4 seconds per slot). Slot count is authoritative; seconds are an estimate.</span></div></section> : null}
          <section className="wl-war-progress-panel">
            <div className="wl-war-panel-head"><div><span>GRADUATION TRACKER</span><h2>{migrated ? 'Curve migrated to DAMM v2' : 'Bonding curve progress'}</h2></div><strong>{migrated ? '100%' : pool.progressPercent + '%'}</strong></div>
            <div className="wl-war-progress-track"><span style={{ width: (migrated ? 100 : Math.min(100, pool.progressBps / 100)) + '%' }} /></div>
            <p>{migrated ? 'DBC state confirms migration. The post-migration DAMM v2 position and LP-lock allocation are shown as unverified until the DAMM v2 position/escrow accounts are independently decoded.' : 'Migration readiness is based on the on-chain quote reserve and configured quote threshold.'}</p>
          </section>

          <section className="wl-war-lower-grid">
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>LIVE SWAP TAPE</span><h2>Recent trades</h2></div><span>{trades.length}</span></div>
              <div className="wl-trade-tape">
                {trades.length ? trades.slice(0, 20).map((trade) => (
                  <div className="wl-trade-row" key={trade.signature}>
                    <b className={trade.side === 'buy' ? 'is-buy' : 'is-sell'}>{trade.side.toUpperCase()}</b>
                    <span>{trade.amountTokens} tokens</span>
                    <strong>{trade.amountSol} SOL</strong>
                    <a href={'https://solscan.io/tx/' + encodeURIComponent(trade.signature) + solscanCluster} target="_blank" rel="noreferrer" aria-label="View trade transaction"><ExternalLink size={12} /></a>
                  </div>
                )) : <div className="wl-war-empty">No parsed swaps for this pool yet.</div>}
              </div>
            </div>
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>SECURITY / MINT AUTHORITIES</span><h2>On-chain checks</h2></div><ShieldCheck size={17} /></div>
              <div className="wl-audit-list">
                <div><span>Mint authority revoked</span><strong>{auditState(security?.mintRevoked)}</strong></div>
                <div><span>Freeze authority revoked</span><strong>{auditState(security?.freezeRevoked)}</strong></div>
                <div><span>DAMM v2 LP lock</span><strong>{security?.lpLock ?? 'Unknown'}</strong></div>
              </div>
              <p className="wl-audit-note">{security?.note ?? 'Security metadata not available.'}</p>
            </div>
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>TOP HOLDERS</span><h2>Largest token accounts</h2></div><Wallet size={16} /></div>
              <div className="wl-holder-list">
                {(detail?.topHolders ?? []).slice(0, 10).map((holder) => (
                  <div key={holder.tokenAccount}><span>{holder.owner ? short(holder.owner) : short(holder.tokenAccount)}</span><b>{amount(holder.amountTokens)}</b></div>
                ))}
                {!detail?.topHolders?.length ? <div className="wl-war-empty">No holder accounts were returned by RPC.</div> : null}
              </div>
            </div>
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>FEE ACCOUNTING</span><h2>Accrued quote fees</h2></div><Clock3 size={16} /></div>
              <div className="wl-audit-list">
                <div><span>Creator accrued</span><strong>{amount(pool.creatorQuoteFeesSol)} SOL</strong></div>
                <div><span>Partner accrued</span><strong>{amount(pool.partnerQuoteFeesSol)} SOL</strong></div>
                <div><span>Protocol accrued</span><strong>{amount(pool.protocolQuoteFeesSol)} SOL</strong></div>
                <div><span>LP fees total (net of protocol)</span><strong>{amount(pool.totalTradingQuoteFeesSol)} SOL</strong></div>
              </div>
              <p className="wl-audit-note">Balances are read from the DBC pool state. They are not proof that a claim transaction can currently execute.</p>
            </div>
          </section>
        </>
      ) : loading ? <div className="wl-war-loading"><RefreshCw size={18} /> Reading DBC pool state…</div> : <div className="wl-war-error">No verified DBC pool telemetry is available for this mint.</div>}
    </main>
  );
}
