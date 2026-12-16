'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, ArrowUpRight, RefreshCw, Search, ShieldCheck, Wallet } from 'lucide-react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import './launchpad-trade.css';

type Pool = {
  poolAddress: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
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
  const walletAddress = connected?.account.address ?? '';

  useEffect(() => {
    if (initialMint && pools.some((pool) => pool.baseMint === initialMint)) {
      setSelectedMint(initialMint);
    } else if (selectedMint && !pools.some((pool) => pool.baseMint === selectedMint)) {
      setSelectedMint('');
    }
  }, [initialMint, pools, selectedMint]);

  function selectPool(mint: string) {
    setSelectedMint(mint);
  }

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
        <div><ShieldCheck size={17} /><strong>Mainnet trading is not released</strong></div>
        <p>The Buy and Sell interface is prepared, but order quotes, signing and broadcasting remain disabled until the Mainnet DBC and DAMM v2 transaction paths pass their separate security and wallet tests.</p>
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
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, ticker or mint" />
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
                    {pool.tokenImage
                      ? <img src={pool.tokenImage} alt="" loading="lazy" />
                      : <span className="wl-trade-token-placeholder">{(pool.tokenSymbol || pool.launchTier).slice(0, 2).toUpperCase()}</span>}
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
              <span>{pools.length ? 'Try a ticker, token name or mint address.' : 'When Blitz or Titan Mainnet launches have been created and verified, they will appear here automatically. This is not demo data.'}</span>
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
            <span className="wl-trade-lock"><ShieldCheck size={13} /> Not live</span>
          </div>

          {selected ? (
            <>
              <div className="wl-trade-selected">
                <span>{selected.tokenName || selected.tokenSymbol || 'WELP launch'}</span>
                <small>{short(selected.baseMint)}</small>
                <div><strong>{formatUsd(selected.spotPriceUsd)}</strong><span>{formatSol(selected.spotPriceSol)}</span></div>
              </div>
              <div className="wl-trade-tabs" role="group" aria-label="Trade direction">
                <button type="button" className={side === 'buy' ? 'is-active is-buy' : ''} onClick={() => setSide('buy')} aria-pressed={side === 'buy'}>Buy</button>
                <button type="button" className={side === 'sell' ? 'is-active is-sell' : ''} onClick={() => setSide('sell')} aria-pressed={side === 'sell'}>Sell</button>
              </div>
              <label className="wl-trade-amount">
                <span>{side === 'buy' ? 'You pay · SOL' : 'You sell · tokens'}</span>
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, '').slice(0, 32))}
                  aria-label={side === 'buy' ? 'SOL amount to buy with' : 'Token amount to sell'}
                />
              </label>
              <div className="wl-trade-quick">
                {(side === 'buy' ? ['0.05', '0.1', '0.25', '0.5'] : ['25%', '50%', '75%', '100%']).map((value) => (
                  <button type="button" key={value} onClick={() => setAmount(value)}>{value}</button>
                ))}
              </div>
              <div className="wl-trade-order-facts">
                <div><span>Execution venue</span><strong>{selected.migrated ? 'DAMM v2 / pending review' : 'Meteora DBC / pending review'}</strong></div>
                <div><span>Live quote</span><strong>Unavailable until enabled</strong></div>
                <div><span>Price impact</span><strong>Not calculated</strong></div>
                <div><span>Wallet transaction</span><strong>Disabled on Mainnet</strong></div>
              </div>
              <button className={'wl-trade-submit ' + (side === 'buy' ? 'is-buy' : 'is-sell')} type="button" disabled>
                {side === 'buy' ? 'Buy' : 'Sell'} unavailable on Mainnet
              </button>
              <p className="wl-trade-order-note">No order is quoted, signed or sent. Do not transfer SOL to a token creator or a displayed address to simulate a trade.</p>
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
        <span>DBC swaps must pass Mainnet simulation and wallet review. Graduated coins need a separately verified DAMM v2 path or a valid Jupiter route. Fees, minimum output and slippage must be shown before every signature.</span>
      </footer>
    </main>
  );
}
