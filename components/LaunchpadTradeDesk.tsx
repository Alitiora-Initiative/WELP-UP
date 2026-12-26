'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, RefreshCw, Search, ShieldCheck, Wallet } from 'lucide-react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { createMeteoraWalletSession } from '@/lib/meteora-wallet';
import {
  prepareWelpMainnetBuy,
  prepareWelpMainnetSell,
  submitWelpMainnetBuy,
  submitWelpMainnetSell,
  type WelpMainnetBuyDraft,
  type WelpMainnetBuyReceipt,
  type WelpMainnetSellDraft,
  type WelpMainnetSellReceipt,
} from '@/lib/launchpad/browser-transactions';
import { formatRawUnits } from '@/lib/launchpad-economics';
import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { Connection, PublicKey } from '@solana/web3.js';
import { MAINNET_DBC_BUYS_ENABLED, MAINNET_DBC_SELLS_ENABLED } from '@/src/config/launchpad';
import './launchpad-trade.css';

type Pool = {
  poolAddress: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  creator: string;
  baseMint: string;
  tokenDecimals: number;
  tokenName: string | null;
  tokenSymbol: string | null;
  tokenImage: string | null;
  quoteReserveSol: string;
  spotPriceSol: string | null;
  spotPriceUsd: string | null;
  fdvSol: string | null;
  fdvUsd: string | null;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  hasSwap: boolean;
};

type PoolFeed = {
  state?: string;
  error?: string;
  total?: number;
  updatedAt?: string;
  new?: Pool[];
  graduating?: Pool[];
  graduated?: Pool[];
  launchTransactionsEnabled?: boolean;
};

type Side = 'buy' | 'sell';
type Candle = { time: number; open: number; high: number; low: number; close: number; volumeSol: number };
type RecentTrade = { signature: string; timestamp: number; side: 'buy' | 'sell'; amountTokens: string; amountSol: string; priceSol: string; feeLamports: string };
type TradeDetail = {
  pool?: { spotPriceSol: string | null; quoteReserveSol: string; progressPercent: string; migrated: boolean; currentFeePercent: string | null };
  candles?: Candle[];
  recentTrades?: RecentTrade[];
  updatedAt?: string;
};

function formatUsd(value: string | null | undefined) {
  if (value == null) return 'Unavailable';
  const amount = Number(value);
  return Number.isFinite(amount)
    ? '$' + amount.toLocaleString('en-US', { maximumFractionDigits: amount >= 100 ? 2 : 6 })
    : 'Unavailable';
}

function formatSol(value: string | null | undefined) {
  if (value == null) return 'Unavailable';
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString('en-US', { maximumFractionDigits: 8 }) + ' SOL'
    : 'Unavailable';
}

function short(value: string) {
  return value.length > 16 ? value.slice(0, 6) + '…' + value.slice(-5) : value;
}

function createMainnetTradeConnection(): Connection {
  if (typeof window === 'undefined') {
    throw new Error('Mainnet wallet balance reads require the WELP same-origin trade service.');
  }
  return new Connection(
    new URL('/api/mainnet-trade/rpc', window.location.origin).toString(),
    'confirmed',
  );
}

function MiniCandleChart({ candles }: { candles: Candle[] }) {
  const rows = candles.filter((row) =>
    [row.open, row.high, row.low, row.close].every(Number.isFinite)
    && row.high > 0 && row.low > 0,
  ).slice(-34);
  if (!rows.length) {
    return <div className="wl-trade-chart-empty">No parsed on-chain swaps yet. WELP will not draw sample candles.</div>;
  }
  const min = Math.min(...rows.map((row) => row.low));
  const max = Math.max(...rows.map((row) => row.high));
  const range = Math.max(max - min, max * 0.000001, 1e-12);
  const width = 520;
  const height = 145;
  const y = (value: number) => 126 - ((value - min) / range) * 108;
  const step = width / rows.length;
  return (
    <svg className="wl-trade-candles" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Recent on-chain WELP token price candles">
      {[20, 55, 90, 125].map((line) => <line key={line} x1="0" y1={line} x2={width} y2={line} stroke="#28352c" strokeDasharray="3 5" />)}
      {rows.map((row, index) => {
        const x = index * step + step / 2;
        const rising = row.close >= row.open;
        return (
          <g key={row.time}>
            <line x1={x} x2={x} y1={y(row.high)} y2={y(row.low)} stroke={rising ? '#a8d75b' : '#e7857b'} strokeWidth="1.2" />
            <rect x={x - Math.max(1.5, step * 0.27)} y={Math.min(y(row.open), y(row.close))} width={Math.max(3, step * 0.54)} height={Math.max(2, Math.abs(y(row.close) - y(row.open)))} rx="1" fill={rising ? '#a8d75b' : '#e7857b'} />
          </g>
        );
      })}
    </svg>
  );
}


export function LaunchpadTradeDesk({ initialMint = '' }: { initialMint?: string }) {
  const connected = useConnectedWallet(client);
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [selectedMint, setSelectedMint] = useState(initialMint);
  const [side, setSide] = useState<Side>('buy');
  const [amount, setAmount] = useState('0.1');
  const [priceDetail, setPriceDetail] = useState<{ mint: string; data: TradeDetail } | null>(null);
  const [detailError, setDetailError] = useState('');
  const [buyDraft, setBuyDraft] = useState<WelpMainnetBuyDraft | null>(null);
  const [buyBusy, setBuyBusy] = useState(false);
  const [buyError, setBuyError] = useState('');
  const [buyReceipt, setBuyReceipt] = useState<WelpMainnetBuyReceipt | null>(null);
  const [sellDraft, setSellDraft] = useState<WelpMainnetSellDraft | null>(null);
  const [sellReceipt, setSellReceipt] = useState<WelpMainnetSellReceipt | null>(null);
  const [tokenBalance, setTokenBalance] = useState<{ key: string; raw: string } | null>(null);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/pools', { cache: 'no-store' });
      const text = await response.text();
      let result: PoolFeed;
      try {
        if (!text.trim()) throw new Error('Empty API response');
        result = JSON.parse(text) as PoolFeed;
      } catch {
        throw new Error('The WELP pool directory returned an invalid response.');
      }
      if (!response.ok) throw new Error(result.error || 'Verified WELP pools are unavailable.');
      setFeed(result);
      setError(result.error || '');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load verified WELP launches.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    // The source API has its own cache. Poll conservatively rather than creating
    // unnecessary RPC demand from every open trade tab.
    const interval = window.setInterval(() => { void refresh(); }, 45_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [refresh]);

  const pools = useMemo(() => {
    const unique = new Map<string, Pool>();
    for (const pool of [...(feed?.new ?? []), ...(feed?.graduating ?? []), ...(feed?.graduated ?? [])]) {
      if (pool.baseMint && pool.poolAddress && pool.configAddress) unique.set(pool.baseMint, pool);
    }
    return [...unique.values()].sort((a, b) => Number(b.progressBps) - Number(a.progressBps));
  }, [feed]);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return pools;
    return pools.filter((pool) =>
      [pool.tokenName ?? '', pool.tokenSymbol ?? '', pool.baseMint, pool.launchTier]
        .some((value) => value.toLowerCase().includes(normalized)),
    );
  }, [pools, query]);

  const selected = pools.find((pool) => pool.baseMint === selectedMint) ?? null;
  const verifiedSelectedMint = selected?.baseMint ?? '';

  const selectedDetail = priceDetail?.mint === verifiedSelectedMint ? priceDetail.data : null;
  const selectedDetailError = detailError;
  const walletAddress = connected?.account.address ?? '';

  const balanceKey = walletAddress && selected ? walletAddress + ':' + selected.baseMint : '';
  const tokenBalanceRaw = tokenBalance && tokenBalance.key === balanceKey ? tokenBalance.raw : null;

  useEffect(() => {
    let cancelled = false;
    if (!walletAddress || !selected) return;
    const baseMint = selected.baseMint;
    const key = walletAddress + ':' + baseMint;
    void (async () => {
      try {
        const connection = createMainnetTradeConnection();
        const ata = getAssociatedTokenAddressSync(new PublicKey(baseMint), new PublicKey(walletAddress), false, TOKEN_PROGRAM_ID);
        const balance = await connection.getTokenAccountBalance(ata, 'confirmed');
        if (!cancelled) setTokenBalance({ key, raw: balance.value.amount });
      } catch {
        if (!cancelled) setTokenBalance({ key, raw: '0' });
      }
    })();
    return () => { cancelled = true; };
  }, [walletAddress, selected]);

  useEffect(() => {
    // Never query token details from a URL parameter alone. The mint must first
    // exist in the current verified WELP directory response.
    if (!verifiedSelectedMint) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/pools/' + encodeURIComponent(verifiedSelectedMint), {
          cache: 'no-store',
          signal: controller.signal,
        });
        const text = await response.text();
        let data: TradeDetail;
        try {
          if (!text.trim()) throw new Error('empty response');
          data = JSON.parse(text) as TradeDetail;
        } catch {
          throw new Error('The selected WELP pool returned an invalid detail response.');
        }
        if (!response.ok) throw new Error('The selected WELP pool detail is unavailable.');
        setPriceDetail({ mint: verifiedSelectedMint, data });
        setDetailError('');
      } catch (caught) {
        if (controller.signal.aborted) return;
        setDetailError(caught instanceof Error ? caught.message : 'Price history is unavailable.');
      }
    })();
    return () => controller.abort();
  }, [verifiedSelectedMint]);

  function selectPool(mint: string) {
    setSelectedMint(mint);
    setBuyDraft(null);
    setBuyReceipt(null);
    setSellDraft(null);
    setSellReceipt(null);
    setBuyError('');
  }

  function clearDrafts() {
    setBuyDraft(null);
    setBuyReceipt(null);
    setSellDraft(null);
    setSellReceipt(null);
  }

  function createWalletSession() {
    if (!connected?.wallet || !connected.account) {
      throw new Error('Connect a Solana Mainnet wallet before preparing a purchase quote.');
    }
    return createMeteoraWalletSession(connected.wallet, connected.account, 'solana:mainnet');
  }

  async function prepareBuyQuote() {
    if (!selected) return;
    setBuyError('');
    setBuyReceipt(null);
    setBuyBusy(true);
    try {
      if (selected.migrated) {
        throw new Error('This coin has graduated. DBC buys stop at graduation; the separate DAMM v2 buy route is not released yet.');
      }
      const draft = await prepareWelpMainnetBuy(createWalletSession(), {
        poolAddress: selected.poolAddress,
        configAddress: selected.configAddress,
        baseMint: selected.baseMint,
        tokenDecimals: selected.tokenDecimals,
        amountSol: amount,
      });
      setBuyDraft(draft);
    } catch (caught) {
      setBuyDraft(null);
      setBuyError(caught instanceof Error ? caught.message : 'A Mainnet DBC buy quote could not be prepared.');
    } finally {
      setBuyBusy(false);
    }
  }

  async function confirmBuy() {
    if (!buyDraft) return;
    setBuyError('');
    setBuyBusy(true);
    try {
      const receipt = await submitWelpMainnetBuy(createWalletSession(), buyDraft);
      setBuyReceipt(receipt);
      setBuyDraft(null);
      await refresh();
    } catch (caught) {
      setBuyError(caught instanceof Error ? caught.message : 'The Mainnet purchase could not be completed.');
    } finally {
      setBuyBusy(false);
    }
  }

  async function prepareSellQuote() {
    if (!selected) return;
    setBuyError('');
    setSellReceipt(null);
    setBuyBusy(true);
    try {
      if (selected.migrated) {
        throw new Error('This coin has graduated. DBC sells stop at graduation; the separate DAMM v2 sell route is not released yet.');
      }
      const draft = await prepareWelpMainnetSell(createWalletSession(), {
        poolAddress: selected.poolAddress,
        configAddress: selected.configAddress,
        baseMint: selected.baseMint,
        tokenDecimals: selected.tokenDecimals,
        amountTokens: amount,
      });
      setSellDraft(draft);
    } catch (caught) {
      setSellDraft(null);
      setBuyError(caught instanceof Error ? caught.message : 'A Mainnet DBC sell quote could not be prepared.');
    } finally {
      setBuyBusy(false);
    }
  }

  async function confirmSell() {
    if (!sellDraft) return;
    setBuyError('');
    setBuyBusy(true);
    try {
      const receipt = await submitWelpMainnetSell(createWalletSession(), sellDraft);
      setSellReceipt(receipt);
      setSellDraft(null);
      try {
        const connection = createMainnetTradeConnection();
        const ata = getAssociatedTokenAddressSync(new PublicKey(receipt.baseMint), new PublicKey(walletAddress), false, TOKEN_PROGRAM_ID);
        const balance = await connection.getTokenAccountBalance(ata, 'confirmed');
        setTokenBalance({ key: walletAddress + ':' + receipt.baseMint, raw: balance.value.amount });
      } catch { setTokenBalance(null); }
      await refresh();
    } catch (caught) {
      setBuyError(caught instanceof Error ? caught.message : 'The Mainnet sale could not be completed.');
    } finally {
      setBuyBusy(false);
    }
  }

  function percentOfBalance(percent: number) {
    if (!selected || tokenBalanceRaw === null) return;
    const raw = (BigInt(tokenBalanceRaw) * BigInt(percent)) / 100n;
    setAmount(formatRawUnits(raw, selected.tokenDecimals, selected.tokenDecimals));
    clearDrafts();
  }

  const tokenBalanceDisplay = selected && tokenBalanceRaw !== null
    ? formatRawUnits(BigInt(tokenBalanceRaw), selected.tokenDecimals, selected.tokenDecimals)
    : null;

  return (
    <main className="wl-trade-page">
      <section className="wl-trade-hero">
        <div>
          <span className="wl-trade-eyebrow"><Activity size={13} /> WELP MARKET / VERIFIED LAUNCHES ONLY</span>
          <h1>Trade the <em>WELP</em> market.</h1>
          <p>Explore coins created through WELP-UP and open their trade panel. The desk only accepts pools returned by the verified WELP Meteora directory.</p>
        </div>
        <div className="wl-trade-hero-wallet">
          <Wallet size={16} />
          <span>{walletAddress ? short(walletAddress) : 'Wallet not connected'}</span>
        </div>
      </section>

      <section className="wl-trade-status" aria-live="polite">
        <div><ShieldCheck size={17} /><strong>Mainnet DBC buys and sells are live · wallet approval required</strong></div>
        <p>WELP verifies an active DBC pool, simulates the exact transaction and shows minimum output and network cost before any wallet prompt. You approve every buy and sell in your own wallet, and WELP reads back the confirmed token and SOL balances. Graduated DAMM v2 trading remains a separate route.</p>
      </section>

      <div className="wl-trade-layout">
        <section className="wl-trade-market">
          <div className="wl-trade-market-head">
            <div><span>MARKET DIRECTORY</span><h2>WELP launches</h2></div>
            <button type="button" onClick={() => void refresh()} disabled={refreshing} aria-label="Refresh WELP launches">
              <RefreshCw size={14} className={refreshing ? 'is-spinning' : ''} /> Refresh
            </button>
          </div>
          <label className="wl-trade-search">
            <Search size={15} />
            <input
              type="search"
              aria-label="Search WELP launches by name, ticker or token mint"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, ticker or mint"
            />
          </label>

          {error ? <div className="wl-trade-error" role="alert">{error}</div> : null}
          <div className="wl-trade-table-head"><span>COIN</span><span>PRICE</span><span>FDV</span><span>STAGE</span></div>
          {loading ? (
            <div className="wl-trade-empty">Loading verified WELP launches from Solana…</div>
          ) : filtered.length ? (
            <div className="wl-trade-rows">
              {filtered.map((pool) => (
                <button
                  type="button"
                  className={'wl-trade-asset' + (selectedMint === pool.baseMint ? ' is-selected' : '')}
                  key={pool.baseMint}
                  onClick={() => selectPool(pool.baseMint)}
                >
                  <span className="wl-trade-asset-name">
                    <span className="wl-trade-token-placeholder">{(pool.tokenSymbol || pool.launchTier).slice(0, 2).toUpperCase()}</span>
                    <span><strong>{pool.tokenName || short(pool.baseMint)}</strong><small>{pool.tokenSymbol || pool.launchTier.toUpperCase()} · {short(pool.baseMint)}</small></span>
                  </span>
                  <span>{formatUsd(pool.spotPriceUsd)}</span>
                  <span>{formatUsd(pool.fdvUsd)}</span>
                  <span><i className={pool.migrated ? 'is-graduated' : ''} />{pool.migrated ? 'Graduated' : pool.progressPercent + '%'}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="wl-trade-empty">
              <strong>{pools.length ? 'No coins match that search.' : 'No verified WELP coins yet.'}</strong>
              <span>{pools.length ? 'Try a ticker, token name or mint address.' : 'No verified WELP coins are currently in the directory. Newly launched pools appear here after on-chain verification. This is not demo data.'}</span>
              <Link href="/coins">Open the full launchpad directory <ArrowUpRight size={13} /></Link>
            </div>
          )}
          <div className="wl-trade-market-foot">
            <span>{pools.length} verified pool{pools.length === 1 ? '' : 's'} · no manually submitted listings</span>
            <span>{feed?.updatedAt ? 'Updated ' + new Date(feed.updatedAt).toLocaleTimeString() : 'Waiting for sourced data'}</span>
          </div>
        </section>

        <aside className="wl-trade-order">
          <div className="wl-trade-order-head">
            <div><span>ORDER PANEL</span><h2>{selected ? (selected.tokenSymbol || selected.launchTier.toUpperCase()) : 'Select a coin'}</h2></div>
            <span className="wl-trade-lock"><ShieldCheck size={13} /> {selected?.migrated ? 'DAMM v2 · pending' : 'Mainnet live'}</span>
          </div>

          {selected ? (
            <>
              <div className="wl-trade-selected">
                <span>{selected.tokenName || selected.tokenSymbol || 'WELP launch'}</span>
                <small>{short(selected.baseMint)}</small>
                <div><strong>{formatUsd(selected.spotPriceUsd)}</strong><span>{formatSol(selected.spotPriceSol)}</span></div>
                <div className="wl-trade-detail-links">
                  <Link href={'/token/' + encodeURIComponent(selected.baseMint)}>Token details <ArrowUpRight size={12} /></Link>
                  <span>{selected.launchTier.toUpperCase()} · {selected.migrated ? 'Graduated' : 'Bonding curve'}</span>
                </div>
              </div>
              <section className="wl-trade-chart-panel">
                <div className="wl-trade-chart-head"><strong>On-chain price action</strong><span>Recent parsed swaps · 1m</span></div>
                {selectedDetailError ? <p className="wl-trade-chart-error">{selectedDetailError}</p> : null}
                <MiniCandleChart candles={selectedDetail?.candles ?? []} />
                <div className="wl-trade-chart-foot">
                  <span>Reserve {formatSol(selected.quoteReserveSol)}</span>
                  <span>{selected.migrated ? 'Graduated' : 'Curve ' + selected.progressPercent}</span>
                </div>
              </section>
              <section className="wl-trade-recent">
                <div className="wl-trade-chart-head"><strong>Recent trades</strong><span>{selectedDetail?.recentTrades?.length ?? 0}</span></div>
                {selectedDetail?.recentTrades?.length ? selectedDetail.recentTrades.slice(0, 5).map((trade) => (
                  <div className="wl-trade-recent-row" key={trade.signature}>
                    <b className={trade.side === 'buy' ? 'is-buy' : 'is-sell'}>{trade.side.toUpperCase()}</b>
                    <span>{trade.amountTokens} tokens</span>
                    <strong>{formatSol(trade.amountSol)}</strong>
                  </div>
                )) : <div className="wl-trade-recent-empty">No parsed trades for this pool yet.</div>}
              </section>
              <div className="wl-trade-tabs" role="group" aria-label="Trade direction">
                <button type="button" className={side === 'buy' ? 'is-active is-buy' : ''} onClick={() => { setSide('buy'); clearDrafts(); if (amount === '' || Number(amount) === 0) setAmount('0.1'); }} aria-pressed={side === 'buy'}>Buy</button>
                <button type="button" className={side === 'sell' ? 'is-active is-sell' : ''} onClick={() => { setSide('sell'); clearDrafts(); setAmount(tokenBalanceRaw !== null && selected ? formatRawUnits(BigInt(tokenBalanceRaw), selected.tokenDecimals, selected.tokenDecimals) : ''); }} aria-pressed={side === 'sell'}>Sell</button>
              </div>
              <label className="wl-trade-amount">
                <span>{side === 'buy' ? 'You pay · SOL' : 'You sell · tokens'}</span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => { setAmount(event.target.value.replace(/[^0-9.]/g, '').slice(0, 32)); clearDrafts(); }}
                  aria-label={side === 'buy' ? 'SOL amount to buy with' : 'Token amount to sell'}
                />
              </label>
              {side === 'sell' ? (
                <p className="wl-trade-order-note">Your balance: {tokenBalanceDisplay ?? (walletAddress ? 'loading…' : 'connect wallet to load')}</p>
              ) : null}
              <div className="wl-trade-quick">
                {side === 'buy' ? ['0.05', '0.1', '0.25', '0.5'].map((value) => (
                  <button type="button" key={value} onClick={() => { setAmount(value); clearDrafts(); }}>{value}</button>
                )) : [25, 50, 75, 100].map((value) => (
                  <button type="button" key={value} disabled={tokenBalanceRaw === null} onClick={() => percentOfBalance(value)}>{value}%</button>
                ))}
              </div>
              <div className="wl-trade-order-facts">
                <div><span>Execution venue</span><strong>{selected.migrated ? 'DAMM v2 · separate route pending' : 'Meteora DBC · exact-input'}</strong></div>
                <div><span>Current anti-sniper fee</span><strong>{selectedDetail?.pool?.currentFeePercent ?? 'Loading on-chain fee'}</strong></div>
                <div><span>Maximum slippage</span><strong>1.00% · enforced on-chain</strong></div>
                <div><span>Wallet transaction</span><strong>{(side === 'buy' ? MAINNET_DBC_BUYS_ENABLED : MAINNET_DBC_SELLS_ENABLED) ? 'Wallet approval required' : 'Signing disabled'}</strong></div>
              </div>
              {selected.migrated ? (
                <p className="wl-trade-order-note">This pool has graduated. WELP will not build a DBC swap against a migrated pool. DAMM v2 buys require their own audited transaction path.</p>
              ) : (
                <button className={'wl-trade-submit ' + (side === 'buy' ? 'is-buy' : 'is-sell')} type="button" onClick={() => void (side === 'buy' ? prepareBuyQuote() : prepareSellQuote())} disabled={buyBusy || !connected}>
                  {buyBusy ? 'Preparing quote…' : side === 'buy' ? (buyDraft ? 'Refresh live buy quote' : 'Get live buy quote') : (sellDraft ? 'Refresh live sell quote' : 'Get live sell quote')}
                </button>
              )}
              {buyError ? <p className="wl-trade-error" role="alert">{buyError}</p> : null}
              {buyDraft ? (
                <section className="wl-trade-buy-quote" aria-live="polite">
                  <strong>Verified Mainnet buy quote</strong>
                  <div><span>You pay</span><b>{buyDraft.amountSol} SOL</b></div>
                  <div><span>Minimum tokens received</span><b>{buyDraft.minimumTokenAmount}</b></div>
                  <div><span>Maximum slippage</span><b>1.00%</b></div>
                  <div><span>Network fee</span><b>{buyDraft.costQuote.transactionFeeSol} SOL</b></div>
                  <div><span>Account rent</span><b>{buyDraft.costQuote.permanentAccountRentSol} SOL</b></div>
                  <div><span>Wallet balance at quote</span><b>{buyDraft.costQuote.payerBalanceSol} SOL</b></div>
                  <div><span>Funding gap</span><b>{buyDraft.costQuote.fundingGapSol} SOL</b></div>
                  <small>Exact transaction simulated at slot {buyDraft.costQuote.simulationSlot}. No wallet signature has been requested. Quote expires after block height {buyDraft.expiresAtBlockHeight}.</small>
                  <button className="wl-trade-submit is-buy" type="button" onClick={() => void confirmBuy()} disabled={buyBusy || !MAINNET_DBC_BUYS_ENABLED}>
                    {MAINNET_DBC_BUYS_ENABLED ? 'Confirm buy in wallet' : 'Wallet signing locked · real-device test pending'}
                  </button>
                  {!MAINNET_DBC_BUYS_ENABLED ? <small>Nothing can be signed or sent from this page until the Mainnet DBC buy release gate is opened.</small> : null}
                </section>
              ) : null}
              {sellDraft ? (
                <section className="wl-trade-buy-quote" aria-live="polite">
                  <strong>Verified Mainnet sell quote</strong>
                  <div><span>You sell</span><b>{sellDraft.amountTokens} tokens</b></div>
                  <div><span>Minimum SOL received</span><b>{sellDraft.minimumSolAmount} SOL</b></div>
                  <div><span>Maximum slippage</span><b>1.00%</b></div>
                  <div><span>Network fee</span><b>{sellDraft.costQuote.transactionFeeSol} SOL</b></div>
                  <div><span>Account rent</span><b>{sellDraft.costQuote.permanentAccountRentSol} SOL</b></div>
                  <div><span>Wallet balance at quote</span><b>{sellDraft.costQuote.payerBalanceSol} SOL</b></div>
                  <div><span>Funding gap</span><b>{sellDraft.costQuote.fundingGapSol} SOL</b></div>
                  <small>Exact transaction simulated at slot {sellDraft.costQuote.simulationSlot}. No wallet signature has been requested. Quote expires after block height {sellDraft.expiresAtBlockHeight}.</small>
                  <button className="wl-trade-submit is-sell" type="button" onClick={() => void confirmSell()} disabled={buyBusy || !MAINNET_DBC_SELLS_ENABLED}>
                    {MAINNET_DBC_SELLS_ENABLED ? 'Confirm sell in wallet' : 'Wallet signing disabled'}
                  </button>
                </section>
              ) : null}
              {sellReceipt ? (
                <div className="wl-trade-buy-receipt" role="status">
                  <strong>Sell confirmed</strong>
                  <span>{sellReceipt.receivedSolAmount} SOL received (minimum {sellReceipt.minimumSolAmount} SOL)</span>
                  <a href={sellReceipt.explorerUrl} target="_blank" rel="noreferrer">View confirmed transaction <ArrowUpRight size={13} /></a>
                </div>
              ) : null}
              {buyReceipt ? (
                <div className="wl-trade-buy-receipt" role="status">
                  <strong>Buy confirmed</strong>
                  <span>{buyReceipt.receivedTokenAmount} tokens received</span>
                  <a href={buyReceipt.explorerUrl} target="_blank" rel="noreferrer">View confirmed transaction <ArrowUpRight size={13} /></a>
                </div>
              ) : null}
              <p className="wl-trade-order-note">Never send SOL to a creator address to imitate a buy. Every buy and sell must use a quoted Meteora pool transaction approved in your connected wallet.</p>
            </>
          ) : (
            <div className="wl-trade-order-placeholder">
              <Wallet size={23} />
              <strong>Choose a verified WELP coin</strong>
              <span>The buy/sell panel will load its sourced price and pool stage when a listed coin is selected.</span>
            </div>
          )}
        </aside>
      </div>

      <footer className="wl-trade-disclaimer">
        <strong>Trading release gates</strong>
        <span>Mainnet DBC buys and sells run through simulation and wallet review with minimum output shown before every signature. Graduated coins need a separately verified DAMM v2 path; DBC swaps stop at graduation.</span>
      </footer>
    </main>
  );
}
