'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CandlestickChart, Check, Clock3, Copy, ExternalLink, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import './launchpad-war-room.css';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { claimWelpPoolFee } from '@/lib/launchpad/browser-transactions';
import { createMeteoraWalletSession } from '@/lib/meteora-wallet';

type Candle = { time: number; open: number; high: number; low: number; close: number; volumeSol: number };

type MarketCandle = { time: number; open: number; high: number; low: number; close: number; volumeUsd: number };
type MarketSnapshot = {
  state: string;
  mint: string;
  updatedAt: string;
  sources: {
    jupiter: { name: string; methodology: string; state: string; usdPrice: number | null; blockId: number | null; decimals: number | null; priceChange24h: number | null };
    dexScreener: { name: string; methodology: string; state: string; dexId: string | null; pairAddress: string | null; url: string | null; priceUsd: number | null; liquidityUsd: number | null; volume24hUsd: number | null; priceChange24h: number | null; buys24h: number | null; sells24h: number | null };
    geckoTerminal: { name: string; methodology: string; state: string; poolAddress: string | null; dexName: string | null; poolName: string | null; priceUsd: number | null; reserveUsd: number | null; volume24hUsd: number | null; candles: MarketCandle[] };
    stryke: { state: string; message: string };
  };
};

type Trade = { signature: string; timestamp: number; side: 'buy' | 'sell'; amountTokens: string; amountSol: string; priceSol: string; feeLamports: string };
type Holder = { tokenAccount: string; owner: string | null; amountRaw: string; amountTokens: string };
type Detail = {
  state?: string;
  error?: string;
  launchTier?: 'blitz' | 'titan';
  config?: {
    tier: 'blitz' | 'titan';
    address: string;
    partnerFeeClaimer: string;
    tokenDecimals: number;
    migrationQuoteThresholdSol: string;
    initialVirtualMarketCapSol: string;
    graduationMarketCapSol: string;
  };
  pool?: {
    launchTier: 'blitz' | 'titan';
    poolAddress: string;
    configAddress: string;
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
    antiSniperPeriodsRemaining: number;
    antiSniperSecondsRemaining: number;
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

const VERIFIED_FIRST_BUY_RECEIPT = {
  mint: 'HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj',
  amount: '133.996229',
  source: 'FhVo3mq...2hmHLuM',
  signature: '2Ksaf8Fq22Nrb87hhTrGUeizAkDPuxUBk3ACvJLwVczXZB6FbcBWGGrjTngnK2sEy2N81zZKUMikB7d3krAp1bzE',
  date: '18 December 2026',
};

function short(value: string) {
  return value.length > 16 ? value.slice(0, 7) + '…' + value.slice(-6) : value;
}

function amount(value: string | undefined) {
  if (value === undefined) return '—';
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-US', { maximumFractionDigits: 6 }) : value;
}

function retryDelayMs(value: string | null): number {
  if (!value?.trim()) return 60_000;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 60_000;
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

function ExternalMarketChart({ candles }: { candles: MarketCandle[] }) {
  const rows = candles.filter((candle) =>
    [candle.open, candle.high, candle.low, candle.close, candle.volumeUsd].every(Number.isFinite)
    && candle.open > 0 && candle.high > 0 && candle.low > 0 && candle.close > 0,
  ).slice(-80);
  if (!rows.length) {
    return <div className="wl-market-chart-empty">GeckoTerminal has not returned verified OHLCV for a top pool of this mint yet. The WELP DBC chart above remains on-chain.</div>;
  }
  const min = Math.min(...rows.map((row) => row.low));
  const max = Math.max(...rows.map((row) => row.high));
  const range = Math.max(max - min, max * 0.000001, 1e-12);
  const maxVolume = Math.max(1, ...rows.map((row) => row.volumeUsd));
  const width = 700;
  const height = 250;
  const xStep = width / rows.length;
  const y = (value: number) => 194 - ((value - min) / range) * 160;
  return (
    <svg className="wl-market-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="External GeckoTerminal pool OHLCV candlestick chart">
      {[30, 70, 110, 150, 194].map((line) => <line key={line} x1="0" y1={line} x2={width} y2={line} stroke="#28352c" strokeDasharray="3 5" />)}
      {rows.map((row, index) => {
        const x = index * xStep + xStep / 2;
        const rising = row.close >= row.open;
        const volumeHeight = Math.max(1, (row.volumeUsd / maxVolume) * 34);
        return (
          <g key={row.time}>
            <line x1={x} x2={x} y1={y(row.high)} y2={y(row.low)} stroke={rising ? '#a8d75b' : '#e7857b'} strokeWidth="1.2" />
            <rect x={x - Math.max(1, xStep * 0.28)} y={Math.min(y(row.open), y(row.close))} width={Math.max(2, xStep * 0.56)} height={Math.max(2, Math.abs(y(row.close) - y(row.open)))} rx="1" fill={rising ? '#a8d75b' : '#e7857b'} />
            <rect x={x - Math.max(1, xStep * 0.28)} y={246 - volumeHeight} width={Math.max(2, xStep * 0.56)} height={volumeHeight} fill={rising ? '#638044' : '#955b57'} opacity=".72" />
          </g>
        );
      })}
    </svg>
  );
}

function auditState(value: boolean | null | undefined) {
  return value === true ? 'Verified revoked' : value === false ? 'Authority active' : 'Unknown';
}

export function LaunchpadTokenWarRoom({ mint }: { mint: string }) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const connected = useConnectedWallet(client);
  const [claimBusy, setClaimBusy] = useState<'creator' | 'partner' | null>(null);
  const [claimError, setClaimError] = useState('');
  const [claimReceipt, setClaimReceipt] = useState<{ type: 'creator' | 'partner'; signature: string; explorerUrl: string } | null>(null);
  const [nextRefreshAllowedAt, setNextRefreshAllowedAt] = useState(0);
  const [marketData, setMarketData] = useState<MarketSnapshot | null>(null);
  const [marketLoading, setMarketLoading] = useState(true);
  const [marketError, setMarketError] = useState('');


  async function copyMint() {
    try {
      await navigator.clipboard.writeText(mint);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  const solscanCluster = ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '';
  const walletSession = connected
    ? createMeteoraWalletSession(
        connected.wallet,
        connected.account,
        ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet',
      )
    : null;

  async function submitClaim(claimType: 'creator' | 'partner') {
    setClaimError('');
    setClaimReceipt(null);
    if (!walletSession || !pool) {
      setClaimError('Connect the wallet that owns this accrued fee balance.');
      return;
    }
    setClaimBusy(claimType);
    try {
      const receipt = await claimWelpPoolFee(walletSession, {
        poolAddress: pool.poolAddress,
        claimType,
      });
      setClaimReceipt({ type: claimType, ...receipt });
      await refresh();
    } catch (caught) {
      setClaimError(caught instanceof Error ? caught.message : 'The fee claim could not be submitted.');
    } finally {
      setClaimBusy(null);
    }
  }

  const refresh = useCallback(async () => {
    if (Date.now() < nextRefreshAllowedAt) return;
    try {
      const response = await fetch('/api/pools/' + encodeURIComponent(mint), { cache: 'default' });
      const responseText = await response.text();
      let data: Detail;
      try {
        if (!responseText.trim()) throw new Error('empty response');
        data = JSON.parse(responseText) as Detail;
      } catch {
        throw new Error(`Pool telemetry returned an invalid response (HTTP ${response.status}).`);
      }
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500) {
          const retryAfter = response.headers.get('Retry-After');
          const cooldown = Math.max(60_000, retryDelayMs(retryAfter));
          setNextRefreshAllowedAt(Date.now() + cooldown);
          setError('Solana RPC is busy. Keeping the last verified data and retrying after ' + Math.ceil(cooldown / 1_000) + ' seconds.');
        } else {
          setError(data.error || 'Pool telemetry is unavailable.');
        }
        return;
      }
      setNextRefreshAllowedAt(0);
      setDetail(data);
      setError('');
    } catch (caught) {
      setNextRefreshAllowedAt(Date.now() + 60_000);
      setError(caught instanceof Error ? caught.message : 'Could not read pool telemetry. Retrying in 60 seconds.');
    } finally {
      setLoading(false);
    }
  }, [mint, nextRefreshAllowedAt]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    // Token details parse multiple RPC accounts and recent transactions.
    // Poll once per minute, and honour server Retry-After cooldowns after HTTP 429.
    const interval = window.setInterval(() => {
      if (Date.now() >= nextRefreshAllowedAt) void refresh();
    }, 60_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [refresh, nextRefreshAllowedAt]);


  useEffect(() => {
    let cancelled = false;
    async function updateMarketData() {
      try {
        const response = await fetch('/api/market/' + encodeURIComponent(mint), { cache: 'no-store' });
        const body = await response.text();
        let result: MarketSnapshot;
        try {
          if (!body.trim()) throw new Error('empty response');
          result = JSON.parse(body) as MarketSnapshot;
        } catch {
          throw new Error('External market data returned an invalid response.');
        }
        if (!response.ok) throw new Error('External market data is unavailable for this verified pool.');
        if (!cancelled) {
          setMarketData(result);
          setMarketError('');
        }
      } catch (caught) {
        if (!cancelled) setMarketError(caught instanceof Error ? caught.message : 'External market data is unavailable.');
      } finally {
        if (!cancelled) setMarketLoading(false);
      }
    }
    const timer = window.setTimeout(() => { void updateMarketData(); }, 0);
    const interval = window.setInterval(() => { void updateMarketData(); }, 60_000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, [mint]);

  function marketUsd(value: number | null | undefined) {
    return value === null || value === undefined || !Number.isFinite(value)
      ? 'Unavailable'
      : '
  const candles = detail?.candles ?? [];
  const migrated = Boolean(pool?.migrated);

  return (
    <main className="wl-war-room">
      <div className="wl-war-back"><Link href="/"><ArrowLeft size={14} /> Back to live launchpad</Link><span>{pool?.launchTier === 'titan' ? 'TITAN · 85 SOL FDV' : pool?.launchTier === 'blitz' ? 'BLITZ · 35 SOL FDV' : 'WELP / METEORA DBC'}</span><span>{migrated ? 'MIGRATED / DAMM v2' : 'VIRTUAL CURVE / DBC'}</span></div>
      <section className="wl-war-hero">
        <div><div className="wl-war-eyebrow">{detail?.launchTier === 'titan' ? 'TITAN / 85 SOL GRADUATION FDV' : detail?.launchTier === 'blitz' ? 'BLITZ / 35 SOL GRADUATION FDV' : 'TOKEN DETAILS'} / ON-CHAIN DATA</div><h1>{short(mint)}</h1><p>Pool and mint state are read from Solana RPC. Balances, reserves, parsed swaps and authority status are derived from on-chain data.</p></div>
        <a href={'https://solscan.io/token/' + encodeURIComponent(mint) + solscanCluster} target="_blank" rel="noreferrer" className="wl-war-explorer">View on Solscan <ExternalLink size={13} /></a>
      </section>

      <section className="wl-war-ca" aria-label="Token contract address">
        <div><span>CONTRACT ADDRESS · {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span><code title={mint}>{mint}</code></div>
        <button type="button" onClick={() => void copyMint()} aria-live="polite">
          {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy CA'}
        </button>
      </section>

      {mint === VERIFIED_FIRST_BUY_RECEIPT.mint ? (
        <section className="wl-first-buy-receipt" aria-label="Verified launch wallet receipt">
          <div>
            <span>INITIAL LAUNCH BUY RECEIPT · {VERIFIED_FIRST_BUY_RECEIPT.date.toUpperCase()}</span>
            <strong>+{VERIFIED_FIRST_BUY_RECEIPT.amount} WLP received</strong>
            <small>Wallet receipt source: {VERIFIED_FIRST_BUY_RECEIPT.source}</small>
          </div>
          <a href={'https://solscan.io/tx/' + VERIFIED_FIRST_BUY_RECEIPT.signature} target="_blank" rel="noreferrer">
            View launch transaction <ExternalLink size={12} />
          </a>
        </section>
      ) : null}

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
            <aside className="wl-war-panel wl-availability-panel">
               <div className="wl-war-panel-head"><div><span>WELP TRADING TERMINAL</span><h2>Trade this coin</h2></div><Wallet size={17} /></div>
               <div className="wl-trading-status">
                 {migrated ? (
                   <>
                     <strong>This coin has graduated to DAMM v2</strong>
                     <p>DBC trading has ended for this coin. DBC swaps stop after graduation. The DAMM v2 transaction path and any Jupiter fallback must pass separate quote, simulation, signing and accounting checks before trading is enabled.</p>
                   </>
                 ) : (
                   <>
                     <strong>Open the WELP buy / sell desk</strong>
                     <p>Use WELP&apos;s verified market list to inspect this coin and choose Buy or Sell. Mainnet DBC buys and sells are live with live quotes and wallet approval.</p>
                   </>
                 )}
                 {connected ? <span className="wl-connected-label">Connected wallet: {short(connected.account.address)}</span> : <span className="wl-connected-label">Connect a Solana Mainnet wallet in the top navigation.</span>}
                 <Link className="wl-trading-cta" href={'/trade?mint=' + encodeURIComponent(mint)}>Open WELP trade desk <ExternalLink size={13} /></Link>
                 <small className="wl-trading-disclaimer">Mainnet DBC buys and sells use live quotes, simulation and explicit wallet approval on the trade desk. Graduated DAMM v2 trading is a separate route.</small>
               </div>
             </aside>
          </section>

          <section className="wl-market-panel">
            <div className="wl-war-panel-head">
              <div><span>EXTERNAL MARKET CONTEXT</span><h2>Aggregated price and liquidity</h2></div>
              <span className="wl-market-updated">{marketData?.updatedAt ? 'Updated ' + new Date(marketData.updatedAt).toLocaleTimeString() : marketLoading ? 'Loading providers…' : 'Provider data unavailable'}</span>
            </div>
            <p className="wl-market-explainer">These are independent market aggregators, not the WELP DBC pool state. The on-chain chart above remains the source of truth for WELP curve trades. External prices may refer to a different pool.</p>
            <div className="wl-market-provider-grid">
              <article>
                <span>JUPITER · LAST-TRADE REFERENCE</span>
                <strong>{marketUsd(marketData?.sources.jupiter.usdPrice)}</strong>
                <small>{marketData?.sources.jupiter.state === 'ok'
                  ? 'Solana block ' + (marketData.sources.jupiter.blockId ?? 'unavailable') + ' · 24h ' + (marketData.sources.jupiter.priceChange24h === null ? '—' : marketData.sources.jupiter.priceChange24h + '%')
                  : marketData?.sources.jupiter.state === 'no_data' ? 'No trusted recent Jupiter price returned.' : 'Source unavailable or not yet loaded.'}</small>
              </article>
              <article>
                <span>DEX SCREENER · BEST LIQUIDITY PAIR</span>
                <strong>{marketUsd(marketData?.sources.dexScreener.priceUsd)}</strong>
                <small>{marketData?.sources.dexScreener.state === 'ok'
                  ? (marketData.sources.dexScreener.dexId ?? 'Solana DEX') + ' · Liquidity ' + marketUsd(marketData.sources.dexScreener.liquidityUsd) + ' · 24h vol ' + marketUsd(marketData.sources.dexScreener.volume24hUsd)
                  : marketData?.sources.dexScreener.state === 'no_data' ? 'No matching Solana base-token pair returned.' : 'Source unavailable or not yet loaded.'}</small>
                {marketData?.sources.dexScreener.url ? <a href={marketData.sources.dexScreener.url} target="_blank" rel="noreferrer">Open selected pair <ExternalLink size={11} /></a> : null}
              </article>
              <article>
                <span>GECKOTERMINAL · TOP RESERVE POOL</span>
                <strong>{marketUsd(marketData?.sources.geckoTerminal.priceUsd)}</strong>
                <small>{marketData?.sources.geckoTerminal.state === 'ok'
                  ? (marketData.sources.geckoTerminal.dexName ?? 'Solana pool') + ' · Reserve ' + marketUsd(marketData.sources.geckoTerminal.reserveUsd) + ' · 24h vol ' + marketUsd(marketData.sources.geckoTerminal.volume24hUsd)
                  : marketData?.sources.geckoTerminal.state === 'no_data' ? 'No indexed pool returned for this mint.' : 'Source unavailable or not yet loaded.'}</small>
                {marketData?.sources.geckoTerminal.poolAddress ? <code>{short(marketData.sources.geckoTerminal.poolAddress)}</code> : null}
              </article>
              <article>
                <span>STRYKE · OPTIONAL PROVIDER</span>
                <strong>{marketData?.sources.stryke.state === 'configured_not_integrated' ? 'Key detected' : 'Not connected'}</strong>
                <small>{marketData?.sources.stryke.message ?? 'Waiting for provider status.'}</small>
              </article>
            </div>
            <div className="wl-market-chart-wrap">
              <div className="wl-market-chart-head"><strong>GeckoTerminal external pool OHLCV</strong><span>1-minute · USD candles · volume below</span></div>
              <ExternalMarketChart candles={marketData?.sources.geckoTerminal.candles ?? []} />
              <div className="wl-market-chart-foot">
                <span>{marketData?.sources.geckoTerminal.poolName ?? 'External pool not selected'}</span>
                <span>This is not WELP DBC trade history.</span>
              </div>
            </div>
            {marketError ? <p className="wl-market-provider-error">{marketError} The on-chain WELP chart remains available independently.</p> : null}
          </section>

          {!migrated && pool.antiSniperActive ? <section className="wl-anti-sniper-banner"><Clock3 size={16} /><div><strong>Anti-sniper fee window active</strong><span>Current scheduled fee: {pool.currentFeePercent ?? '—'}% · {pool.antiSniperPeriodsRemaining} periods remain ({Math.ceil(pool.antiSniperSecondsRemaining)} seconds on the timestamp-based schedule).</span></div></section> : null}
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
              <p className="wl-audit-note">These fees are accrued in SOL on the Meteora DBC pool. Fee claims are disabled on Mainnet in this release; DAMM v2 LP fee collection is a separate release gate.</p>
              <p className="wl-audit-note">Mainnet fee claims are disabled in this release.</p>
              <div className="wl-claim-controls">
                <button type="button" disabled={ACTIVE_CLUSTER !== 'devnet' || !connected || connected.account.address !== pool.creator || migrated || claimBusy !== null || !pool.creatorQuoteFeesSol || Number(pool.creatorQuoteFeesSol) <= 0} onClick={() => void submitClaim('creator')}>
                  {claimBusy === 'creator' ? 'Claiming…' : 'Claim creator fees'}
                </button>
                <button type="button" disabled={ACTIVE_CLUSTER !== 'devnet' || !connected || connected.account.address !== detail?.config?.partnerFeeClaimer || migrated || claimBusy !== null || !pool.partnerQuoteFeesSol || Number(pool.partnerQuoteFeesSol) <= 0} onClick={() => void submitClaim('partner')}>
                  {claimBusy === 'partner' ? 'Claiming…' : 'Claim partner fees'}
                </button>
              </div>
              {claimError ? <div className="wl-war-error" role="alert">{claimError}</div> : null}
              {claimReceipt ? <div className="wl-transaction-receipt">{claimReceipt.type} fee claim confirmed. <a href={claimReceipt.explorerUrl} target="_blank" rel="noreferrer">View transaction <ExternalLink size={12} /></a></div> : null}
            </div>
          </section>
        </>
      ) : loading ? <div className="wl-war-loading"><RefreshCw size={18} /> Reading DBC pool state…</div> : <div className="wl-war-error">No verified DBC pool telemetry is available for this mint.</div>}
    </main>
  );
}
 + value.toLocaleString('en-US', { maximumFractionDigits: value < 1 ? 8 : 2 });
  }
  const pool = detail?.pool;
  const security = detail?.security;
  const trades = detail?.recentTrades ?? [];
  const candles = detail?.candles ?? [];
  const migrated = Boolean(pool?.migrated);

  return (
    <main className="wl-war-room">
      <div className="wl-war-back"><Link href="/"><ArrowLeft size={14} /> Back to live launchpad</Link><span>{pool?.launchTier === 'titan' ? 'TITAN · 85 SOL FDV' : pool?.launchTier === 'blitz' ? 'BLITZ · 35 SOL FDV' : 'WELP / METEORA DBC'}</span><span>{migrated ? 'MIGRATED / DAMM v2' : 'VIRTUAL CURVE / DBC'}</span></div>
      <section className="wl-war-hero">
        <div><div className="wl-war-eyebrow">{detail?.launchTier === 'titan' ? 'TITAN / 85 SOL GRADUATION FDV' : detail?.launchTier === 'blitz' ? 'BLITZ / 35 SOL GRADUATION FDV' : 'TOKEN DETAILS'} / ON-CHAIN DATA</div><h1>{short(mint)}</h1><p>Pool and mint state are read from Solana RPC. Balances, reserves, parsed swaps and authority status are derived from on-chain data.</p></div>
        <a href={'https://solscan.io/token/' + encodeURIComponent(mint) + solscanCluster} target="_blank" rel="noreferrer" className="wl-war-explorer">View on Solscan <ExternalLink size={13} /></a>
      </section>

      <section className="wl-war-ca" aria-label="Token contract address">
        <div><span>CONTRACT ADDRESS · {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span><code title={mint}>{mint}</code></div>
        <button type="button" onClick={() => void copyMint()} aria-live="polite">
          {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy CA'}
        </button>
      </section>

      {mint === VERIFIED_FIRST_BUY_RECEIPT.mint ? (
        <section className="wl-first-buy-receipt" aria-label="Verified launch wallet receipt">
          <div>
            <span>INITIAL LAUNCH BUY RECEIPT · {VERIFIED_FIRST_BUY_RECEIPT.date.toUpperCase()}</span>
            <strong>+{VERIFIED_FIRST_BUY_RECEIPT.amount} WLP received</strong>
            <small>Wallet receipt source: {VERIFIED_FIRST_BUY_RECEIPT.source}</small>
          </div>
          <a href={'https://solscan.io/tx/' + VERIFIED_FIRST_BUY_RECEIPT.signature} target="_blank" rel="noreferrer">
            View launch transaction <ExternalLink size={12} />
          </a>
        </section>
      ) : null}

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
            <aside className="wl-war-panel wl-availability-panel">
               <div className="wl-war-panel-head"><div><span>WELP TRADING TERMINAL</span><h2>Trade this coin</h2></div><Wallet size={17} /></div>
               <div className="wl-trading-status">
                 {migrated ? (
                   <>
                     <strong>This coin has graduated to DAMM v2</strong>
                     <p>DBC trading has ended for this coin. DBC swaps stop after graduation. The DAMM v2 transaction path and any Jupiter fallback must pass separate quote, simulation, signing and accounting checks before trading is enabled.</p>
                   </>
                 ) : (
                   <>
                     <strong>Open the WELP buy / sell desk</strong>
                     <p>Use WELP&apos;s verified market list to inspect this coin and choose Buy or Sell. Mainnet DBC buys and sells are live with live quotes and wallet approval.</p>
                   </>
                 )}
                 {connected ? <span className="wl-connected-label">Connected wallet: {short(connected.account.address)}</span> : <span className="wl-connected-label">Connect a Solana Mainnet wallet in the top navigation.</span>}
                 <Link className="wl-trading-cta" href={'/trade?mint=' + encodeURIComponent(mint)}>Open WELP trade desk <ExternalLink size={13} /></Link>
                 <small className="wl-trading-disclaimer">Mainnet DBC buys and sells use live quotes, simulation and explicit wallet approval on the trade desk. Graduated DAMM v2 trading is a separate route.</small>
               </div>
             </aside>
          </section>

          <section className="wl-market-panel">
            <div className="wl-war-panel-head">
              <div><span>EXTERNAL MARKET CONTEXT</span><h2>Aggregated price and liquidity</h2></div>
              <span className="wl-market-updated">{marketData?.updatedAt ? 'Updated ' + new Date(marketData.updatedAt).toLocaleTimeString() : marketLoading ? 'Loading providers…' : 'Provider data unavailable'}</span>
            </div>
            <p className="wl-market-explainer">These are independent market aggregators, not the WELP DBC pool state. The on-chain chart above remains the source of truth for WELP curve trades. External prices may refer to a different pool.</p>
            <div className="wl-market-provider-grid">
              <article>
                <span>JUPITER · LAST-TRADE REFERENCE</span>
                <strong>{marketUsd(marketData?.sources.jupiter.usdPrice)}</strong>
                <small>{marketData?.sources.jupiter.state === 'ok'
                  ? 'Solana block ' + (marketData.sources.jupiter.blockId ?? 'unavailable') + ' · 24h ' + (marketData.sources.jupiter.priceChange24h === null ? '—' : marketData.sources.jupiter.priceChange24h + '%')
                  : marketData?.sources.jupiter.state === 'no_data' ? 'No trusted recent Jupiter price returned.' : 'Source unavailable or not yet loaded.'}</small>
              </article>
              <article>
                <span>DEX SCREENER · BEST LIQUIDITY PAIR</span>
                <strong>{marketUsd(marketData?.sources.dexScreener.priceUsd)}</strong>
                <small>{marketData?.sources.dexScreener.state === 'ok'
                  ? (marketData.sources.dexScreener.dexId ?? 'Solana DEX') + ' · Liquidity ' + marketUsd(marketData.sources.dexScreener.liquidityUsd) + ' · 24h vol ' + marketUsd(marketData.sources.dexScreener.volume24hUsd)
                  : marketData?.sources.dexScreener.state === 'no_data' ? 'No matching Solana base-token pair returned.' : 'Source unavailable or not yet loaded.'}</small>
                {marketData?.sources.dexScreener.url ? <a href={marketData.sources.dexScreener.url} target="_blank" rel="noreferrer">Open selected pair <ExternalLink size={11} /></a> : null}
              </article>
              <article>
                <span>GECKOTERMINAL · TOP RESERVE POOL</span>
                <strong>{marketUsd(marketData?.sources.geckoTerminal.priceUsd)}</strong>
                <small>{marketData?.sources.geckoTerminal.state === 'ok'
                  ? (marketData.sources.geckoTerminal.dexName ?? 'Solana pool') + ' · Reserve ' + marketUsd(marketData.sources.geckoTerminal.reserveUsd) + ' · 24h vol ' + marketUsd(marketData.sources.geckoTerminal.volume24hUsd)
                  : marketData?.sources.geckoTerminal.state === 'no_data' ? 'No indexed pool returned for this mint.' : 'Source unavailable or not yet loaded.'}</small>
                {marketData?.sources.geckoTerminal.poolAddress ? <code>{short(marketData.sources.geckoTerminal.poolAddress)}</code> : null}
              </article>
              <article>
                <span>STRYKE · OPTIONAL PROVIDER</span>
                <strong>{marketData?.sources.stryke.state === 'configured_not_integrated' ? 'Key detected' : 'Not connected'}</strong>
                <small>{marketData?.sources.stryke.message ?? 'Waiting for provider status.'}</small>
              </article>
            </div>
            <div className="wl-market-chart-wrap">
              <div className="wl-market-chart-head"><strong>GeckoTerminal external pool OHLCV</strong><span>1-minute · USD candles · volume below</span></div>
              <ExternalMarketChart candles={marketData?.sources.geckoTerminal.candles ?? []} />
              <div className="wl-market-chart-foot">
                <span>{marketData?.sources.geckoTerminal.poolName ?? 'External pool not selected'}</span>
                <span>This is not WELP DBC trade history.</span>
              </div>
            </div>
            {marketError ? <p className="wl-market-provider-error">{marketError} The on-chain WELP chart remains available independently.</p> : null}
          </section>

          {!migrated && pool.antiSniperActive ? <section className="wl-anti-sniper-banner"><Clock3 size={16} /><div><strong>Anti-sniper fee window active</strong><span>Current scheduled fee: {pool.currentFeePercent ?? '—'}% · {pool.antiSniperPeriodsRemaining} periods remain ({Math.ceil(pool.antiSniperSecondsRemaining)} seconds on the timestamp-based schedule).</span></div></section> : null}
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
              <p className="wl-audit-note">These fees are accrued in SOL on the Meteora DBC pool. Fee claims are disabled on Mainnet in this release; DAMM v2 LP fee collection is a separate release gate.</p>
              <p className="wl-audit-note">Mainnet fee claims are disabled in this release.</p>
              <div className="wl-claim-controls">
                <button type="button" disabled={ACTIVE_CLUSTER !== 'devnet' || !connected || connected.account.address !== pool.creator || migrated || claimBusy !== null || !pool.creatorQuoteFeesSol || Number(pool.creatorQuoteFeesSol) <= 0} onClick={() => void submitClaim('creator')}>
                  {claimBusy === 'creator' ? 'Claiming…' : 'Claim creator fees'}
                </button>
                <button type="button" disabled={ACTIVE_CLUSTER !== 'devnet' || !connected || connected.account.address !== detail?.config?.partnerFeeClaimer || migrated || claimBusy !== null || !pool.partnerQuoteFeesSol || Number(pool.partnerQuoteFeesSol) <= 0} onClick={() => void submitClaim('partner')}>
                  {claimBusy === 'partner' ? 'Claiming…' : 'Claim partner fees'}
                </button>
              </div>
              {claimError ? <div className="wl-war-error" role="alert">{claimError}</div> : null}
              {claimReceipt ? <div className="wl-transaction-receipt">{claimReceipt.type} fee claim confirmed. <a href={claimReceipt.explorerUrl} target="_blank" rel="noreferrer">View transaction <ExternalLink size={12} /></a></div> : null}
            </div>
          </section>
        </>
      ) : loading ? <div className="wl-war-loading"><RefreshCw size={18} /> Reading DBC pool state…</div> : <div className="wl-war-error">No verified DBC pool telemetry is available for this mint.</div>}
    </main>
  );
}
