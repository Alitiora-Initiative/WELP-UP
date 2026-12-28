'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, Copy, RefreshCw } from 'lucide-react';
import './devnet-market.css';

type Coin = {
  network: 'devnet';
  tier: 'blitz' | 'titan';
  name: string;
  symbol: string;
  poolAddress: string;
  configAddress: string;
  mint: string;
  spotPriceSol: string | null;
  marketCapSol: string | null;
  quoteReserveSol: string;
  progressPercent: string;
  migrated: boolean;
  hasSwap: boolean;
  chartScope: 'live_dbc' | 'historical_dbc_before_graduation';
  explorerUrl: string;
};
type Directory = {
  network?: string;
  state?: string;
  total?: number;
  coins?: Coin[];
  state?: 'operational' | 'partial' | 'rpc_unavailable';
  errors?: Array<{ tier: string; error: string }>;
  updatedAt?: string;
};

function short(value: string) {
  return value.length > 18 ? value.slice(0, 8) + '…' + value.slice(-6) : value;
}
function amount(value: string | null, suffix = '') {
  if (value === null) return 'Unavailable';
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed.toLocaleString('en-US', { maximumFractionDigits: 8 }) + suffix : 'Unavailable';
}

export function DevnetCoinDirectory() {
  const [directory, setDirectory] = useState<Directory | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [copiedMint, setCopiedMint] = useState('');

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const response = await fetch('/api/devnet/pools', { cache: 'no-store' });
      const body = await response.json() as Directory;
      if (!response.ok) throw new Error(body.errors?.[0]?.error || 'Devnet test coin data is unavailable.');
      if (body.network !== 'devnet') throw new Error('The Devnet directory returned a network mismatch.');
      setDirectory(body);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read Devnet coin data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => { void refresh(); }, 0);
    const interval = window.setInterval(() => { void refresh(); }, 45_000);
    return () => { window.clearTimeout(first); window.clearInterval(interval); };
  }, [refresh]);

  async function copyMint(mint: string) {
    try {
      await navigator.clipboard.writeText(mint);
      setCopiedMint(mint);
    } catch {
      setCopiedMint('');
    }
  }

  return (
    <main className="wl-devnet-market">
      <header className="wl-devnet-heading">
        <div>
          <span className="wl-devnet-kicker"><i /> SOLANA DEVNET · TEST NETWORK ONLY</span>
          <h1>Devnet coin charts</h1>
          <p>Live on-chain reads for WELP’s certified test coins. This directory is isolated from the Mainnet coin list and does not represent real-money markets.</p>
        </div>
        <div className="wl-devnet-heading-actions">
          <button type="button" onClick={() => void refresh()} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'is-spinning' : ''} /> Refresh
          </button>
          <Link href="/devnet-evidence">Test evidence <ArrowUpRight size={14} /></Link>
        </div>
      </header>

      <section className="wl-devnet-warning" role="note">
        <strong>DEVNET · TEST TOKENS · NO MAINNET VALUE</strong>
        <span>Wallets must be switched to Solana Devnet to view or interact with these test assets. Never send Mainnet funds to a Devnet address.</span>
      </section>

      <div className="wl-devnet-directory-meta">
        <span><Activity size={14} /> {directory?.state === 'rpc_unavailable'
          || (!directory && error)
          || (directory?.state === 'partial' && Boolean(directory.errors?.length) && (directory.total ?? 0) === 0)
          ? 'Certified coin count unavailable'
          : directory?.state === 'partial' && Boolean(directory.errors?.length)
            ? (directory?.total ?? 0) + ' verified coins · partial directory'
            : (directory?.total ?? '—') + ' certified test coins'}</span>
        <span>{directory?.updatedAt ? 'Verified ' + new Date(directory.updatedAt).toLocaleTimeString() : 'Waiting for Devnet RPC'}</span>
      </div>

      {error ? (
        <div className="wl-devnet-error" role="alert">
          {error}
          {directory?.coins?.length ? <p>Showing the last verified Devnet coin records. Refresh again when the Devnet RPC recovers.</p> : <p>No coin count or chart has been inferred from this failed read.</p>}
        </div>
      ) : null}
      {loading ? <div className="wl-devnet-empty"><RefreshCw size={18} className="is-spinning" /> Reading Solana Devnet…</div> : null}
      {!loading && directory?.coins?.length ? (
        <section className="wl-devnet-coin-grid" aria-label="Certified Devnet coins">
          {directory.coins.map((coin) => (
            <article className="wl-devnet-coin-card" key={coin.mint}>
              <div className="wl-devnet-coin-top">
                <div className="wl-devnet-coin-mark">{coin.symbol.slice(0, 1)}</div>
                <div className="wl-devnet-coin-title">
                  <h2>{coin.name}</h2>
                  <span>${coin.symbol} · {coin.tier.toUpperCase()}</span>
                </div>
                <span className="wl-devnet-test-pill">DEVNET TEST</span>
              </div>
              <div className="wl-devnet-coin-state">
                <span className={coin.migrated ? 'is-graduated' : 'is-curve'}>{coin.migrated ? 'Graduated · DAMM v2' : 'Bonding curve · DBC'}</span>
                <span>{coin.hasSwap ? 'On-chain swap history' : 'No swap observed'}</span>
              </div>
              <div className="wl-devnet-coin-stats">
                <div><small>{coin.migrated ? 'LAST DBC PRICE' : 'DBC SPOT PRICE'}</small><strong>{amount(coin.spotPriceSol, ' SOL')}</strong></div>
                <div><small>{coin.migrated ? 'LAST DBC FDV ESTIMATE' : 'MARKET CAP ESTIMATE'}</small><strong>{amount(coin.marketCapSol, ' SOL')}</strong></div>
                <div><small>QUOTE RESERVE</small><strong>{amount(coin.quoteReserveSol, ' SOL')}</strong></div>
                <div><small>CURVE PROGRESS</small><strong>{coin.migrated ? '100%' : coin.progressPercent + '%'}</strong></div>
              </div>
              <div className="wl-devnet-coin-address">
                <code title={coin.mint}>{short(coin.mint)}</code>
                <button type="button" onClick={() => void copyMint(coin.mint)} aria-label="Copy Devnet mint address">
                  <Copy size={13} /> {copiedMint === coin.mint ? 'Copied' : 'Copy mint'}
                </button>
              </div>
              <div className="wl-devnet-card-actions">
                <Link href={'/devnet/token/' + encodeURIComponent(coin.mint)}>Open live chart <ArrowUpRight size={14} /></Link>
                <a href={'https://explorer.solana.com/address/' + encodeURIComponent(coin.mint) + '?cluster=devnet'} target="_blank" rel="noreferrer">Mint on Explorer <ArrowUpRight size={13} /></a>
              </div>
              {coin.chartScope === 'historical_dbc_before_graduation' ? (
                <p className="wl-devnet-chart-note">Chart contains historical DBC trades before graduation. Post-graduation DAMM v2 trades are not yet included.</p>
              ) : null}
            </article>
          ))}
        </section>
      ) : null}
      {!loading && !error && !directory?.coins?.length && !directory?.errors?.length ? (
        <div className="wl-devnet-empty">The Devnet RPC was read successfully, but no certified WELP test coin pools were found. No sample coins or chart data are shown.</div>
      ) : null}
      {!loading && !error && !directory?.coins?.length && Boolean(directory?.errors?.length) ? (
        <div className="wl-devnet-partial">Devnet returned an incomplete directory. WELP will not report zero certified coins until both tier checks are available.</div>
      ) : null}
      {directory?.errors?.length ? (
        <div className="wl-devnet-partial" role="status">
          {directory.errors.map((item) => <p key={item.tier}>{item.tier.toUpperCase()}: {item.error}</p>)}
        </div>
      ) : null}
    </main>
  );
}
