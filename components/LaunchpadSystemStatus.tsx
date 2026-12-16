'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, CircleAlert, RefreshCw, ShieldCheck } from 'lucide-react';
import './launchpad-status.css';

type Check = { name: string; state: string; detail: string };
type Status = {
  provider?: string;
  updatedAt?: string;
  overall?: string;
  checks?: Check[];
  creatorLaunchesEnabled?: boolean;
  creatorLaunchesEndToEndVerified?: boolean;
  tradingEnabled?: boolean;
  mainnetConfigInitializationEnabled?: boolean;
  error?: string;
};

function tone(state: string) {
  if (/unavailable|not configured|disabled|unverified|awaiting/i.test(state)) return 'is-warning';
  if (/operational|configured|verified/i.test(state)) return 'is-good';
  return 'is-neutral';
}

export function LaunchpadSystemStatus() {
  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/status', { cache: 'no-store' });
      const result = await response.json() as Status;
      if (!response.ok) throw new Error(result.error || 'Launchpad status is unavailable.');
      setStatus(result);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Launchpad status is unavailable.');
      setStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh(), 0);
    return () => window.clearTimeout(timer);
  }, [refresh]);

  return (
    <main className="wl-status-page">
      <header className="wl-status-hero">
        <div>
          <div className="wl-status-eyebrow"><Activity size={14} /> LAUNCHPAD SERVICE CHECKS</div>
          <h1>System <span>status.</span></h1>
          <p>Current connectivity and configuration checks for the WELP-UP Meteora DBC launchpad. A configured provider is not proof that every individual request will succeed.</p>
        </div>
        <button type="button" className="wl-status-refresh" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'wl-status-spin' : ''} /> Refresh checks
        </button>
      </header>

      <section className="wl-status-overview">
        <div className="wl-status-overview-icon"><ShieldCheck size={22} /></div>
        <div>
          <span>OVERALL STATUS</span>
          <strong>{loading && !status ? 'Checking services…' : status?.overall || (error ? 'Status unavailable' : 'Waiting for checks')}</strong>
          <small>{status?.updatedAt ? 'Updated ' + new Date(status.updatedAt).toLocaleString() : 'Status is read from the current API response.'}</small>
        </div>
        <span className={'wl-status-pill ' + tone(status?.overall || 'unknown')}>{error ? 'UNAVAILABLE' : loading ? 'CHECKING' : 'LIVE CHECK'}</span>
      </section>

      {error ? <div className="wl-status-error" role="alert"><CircleAlert size={16} /> {error}</div> : null}

      <section className="wl-status-grid" aria-label="Launchpad service checks">
        {(status?.checks ?? []).map((item) => (
          <article className="wl-status-card" key={item.name}>
            <div className="wl-status-card-head">
              <span>{item.name}</span>
              <span className={'wl-status-pill ' + tone(item.state)}>{item.state}</span>
            </div>
            <p>{item.detail}</p>
          </article>
        ))}
        {!loading && !error && status && !status.checks?.length ? (
          <div className="wl-status-empty">The status endpoint did not return service checks.</div>
        ) : null}
      </section>

      <section className="wl-status-boundary">
        <CheckCircle2 size={18} />
        <div>
          <strong>{status?.creatorLaunchesEnabled ? 'Creator launch code enabled · live verification pending' : 'Transaction scope'}</strong>
          <p>{status?.creatorLaunchesEnabled
            ? 'Creator-owned Mainnet PoolConfig setup and atomic DBC pool + first-buy launches are enabled in code and require a live quote, simulation and explicit wallet approval. A successful real-device Mainnet launch has not yet been recorded. Mainnet swaps, DBC fee claims and DAMM v2 migration remain disabled. This status page does not authorize a wallet transaction.'
            : 'This status page is read-only. Check the current API response for the enabled transaction scope; no wallet transaction is authorized here.'}</p>
        </div>
      </section>
      <nav className="wl-status-resource-links" aria-label="Related system pages">
        <Link href="/devnet-evidence">Review public Devnet test records <ArrowUpRight size={14} /></Link>
        <Link href="/liquidity">Inspect liquidity and lock evidence <ArrowUpRight size={14} /></Link>
      </nav>
    </main>
  );
}
