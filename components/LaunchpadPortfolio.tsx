'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import { client } from '@/components/Providers';
import './launchpad-portfolio.css';

type Holding = { mint: string; amountTokens: string; priceUsd: number | null; valueUsd: number | null; graduated: boolean };
type PortfolioData = {
  state?: string;
  error?: string;
  sol?: { amount: string; priceUsd: number | null; valueUsd: number | null };
  tokens?: Holding[];
  updatedAt?: string;
};

function usd(value: number | null | undefined) {
  return value === null || value === undefined || !Number.isFinite(value)
    ? 'Unavailable'
    : '$' + value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function short(value: string) {
  return value.slice(0, 6) + '…' + value.slice(-5);
}

export function LaunchpadPortfolio() {
  const connected = useConnectedWallet(client);
  const owner = connected?.account.address ?? '';
  const [data, setData] = useState<PortfolioData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!owner) return;
    setLoading(true);
    try {
      const response = await fetch('/api/portfolio/' + encodeURIComponent(owner), { cache: 'no-store' });
      const result = await response.json() as PortfolioData;
      if (!response.ok) throw new Error(result.error || 'Portfolio RPC read failed.');
      setData(result);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Wallet portfolio is unavailable.');
    } finally {
      setLoading(false);
    }
  }, [owner]);

  useEffect(() => {
    if (!owner) return;
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    const interval = window.setInterval(() => { void refresh(); }, 20_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [owner, refresh]);

  const holdings = data?.tokens ?? [];
  const tokenValue = holdings.reduce((sum, token) => sum + (token.valueUsd ?? 0), 0);
  const total = (data?.sol?.valueUsd ?? 0) + tokenValue;

  return (
    <main className="wl-portfolio-page">
      <div className="wl-portfolio-head"><div><div className="wl-portfolio-eyebrow">WALLET / OWNED LAUNCHPAD TOKENS</div><h1>My coins & <span>holdings.</span></h1><p>Balances are fetched from public Solana token accounts owned by the connected wallet. WELP never asks for custody or signing keys.</p></div>{owner ? <button onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} /> Refresh</button> : null}</div>
      {!owner ? (
        <section className="wl-portfolio-connect"><Wallet size={24} /><strong>Connect your Solana wallet</strong><span>Your DBC token holdings and SOL valuation will appear here once a wallet is connected using the wallet control in the header.</span></section>
      ) : (
        <>
          {error ? <div className="wl-portfolio-error" role="alert">{error}</div> : null}
          <section className="wl-portfolio-total">
            <div><small>ESTIMATED PORTFOLIO VALUE</small><strong>{data ? usd(total) : '—'}</strong><span>{short(owner)}</span></div>
            <div><small>NATIVE SOL</small><strong>{data?.sol?.amount ?? '—'} SOL</strong><span>{usd(data?.sol?.valueUsd)}</span></div>
            <div><small>WELP DBC COINS</small><strong>{data ? holdings.length : '—'}</strong><span>RPC token-account reads</span></div>
          </section>
          <section className="wl-portfolio-list">
            <div className="wl-portfolio-section-head"><div><span>ON-CHAIN TOKEN BALANCES</span><h2>Your DBC holdings</h2></div><small>{loading ? 'Refreshing' : data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—'}</small></div>
            {holdings.length ? holdings.map((holding) => (
              <div className="wl-holding-row" key={holding.mint}>
                <div><strong>{short(holding.mint)}</strong><small>{holding.graduated ? 'DAMM v2 migrated' : 'DBC curve'}</small></div>
                <div><small>BALANCE</small><b>{Number(holding.amountTokens).toLocaleString('en-US', { maximumFractionDigits: 6 })}</b></div>
                <div><small>VALUE</small><b>{usd(holding.valueUsd)}</b></div>
                <div className="wl-holding-actions"><Link href={'/token/' + holding.mint}><ArrowUpRight size={13} /> Details</Link><Link className="wl-action-status" href={'/trade?mint=' + encodeURIComponent(holding.mint)}>Trade desk</Link></div>
              </div>
            )) : <div className="wl-portfolio-empty">{loading ? 'Reading wallet token accounts from Helius…' : 'No tokens from the configured WELP DBC launchpad were found in this wallet.'}</div>}
          </section>
          <p className="wl-portfolio-note">USD values use the live SOL/USD feed and current DBC curve prices. Migrated DAMM v2 prices remain unavailable until a DAMM v2 pool price reader is independently verified. Trade links open the WELP order desk. Mainnet DBC buys and sells are available only for verified, non-graduated pools; graduated pools remain unavailable until the separate DAMM v2 route is released.</p>
        </>
      )}
    </main>
  );
}
