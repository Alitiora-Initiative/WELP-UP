'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, CircleAlert, RefreshCw, ShieldCheck } from 'lucide-react';
import './launchpad-status.css';

type Check = { name: string; state: string; detail: string; transactionUrl?: string; configAddress?: string };
type Status = {
  provider?: string;
  updatedAt?: string;
  overall?: string;
  checks?: Check[];
  creatorLaunchesEnabled?: boolean;
  creatorLaunchesEndToEndVerified?: boolean;
  mainnetDbcCreatorFeeClaimsEnabled?: boolean;
  mainnetDbcFeeClaimsPilotEnabled?: boolean;
  mainnetMigrationEnabled?: boolean;
  mainnetDammV2LpClaimsEnabled?: boolean;
  creatorLaunchFirstMainnetReceiptRecorded?: boolean;
  creatorLaunchFirstMainnetReceipt?: { recordedAt?: string; signature?: string; mint?: string; pool?: string; transactionUrl?: string } | null;
  devnetMigration?: { verified?: boolean; network?: string; tier?: string; workflowRunId?: number; workflowRunUrl?: string; dammV2PoolAddress?: string; positionCount?: number; permanentLockVerified?: boolean; unlockedLiquidity?: string; vestedLiquidity?: string };
  tradingEnabled?: boolean;
  mainnetConfigInitializationEnabled?: boolean;
  mainnetPartnerConfigsImmutable?: boolean;
  releaseSha?: string | null;
  error?: string;
};

function tone(state: string) {
  if (/unavailable|not configured|disabled|unverified|awaiting|gated/i.test(state)) return 'is-warning';
  if (/operational|configured|verified|recorded|confirmed/i.test(state)) return 'is-good';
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
          <small>{status?.updatedAt ? 'Updated ' + new Date(status.updatedAt).toLocaleString() : 'Status is read from the current API response.'}{status?.releaseSha ? ' · Release ' + status.releaseSha.slice(0, 8) : ''}</small>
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
            {item.transactionUrl ? <a className="wl-status-proof-link" href={item.transactionUrl} target="_blank" rel="noreferrer">View finalized setup receipt <ArrowUpRight size={13} /></a> : null}
          </article>
        ))}
        {!loading && !error && status && !status.checks?.length ? (
          <div className="wl-status-empty">The status endpoint did not return service checks.</div>
        ) : null}
      </section>

      <section className="wl-status-boundary">
        <CheckCircle2 size={18} />
        <div>
          <strong>{status?.creatorLaunchesEnabled && status.creatorLaunchFirstMainnetReceiptRecorded ? 'First Mainnet launch receipt recorded · broader wallet/device checks pending' : status?.creatorLaunchesEnabled ? 'Creator launch enabled · first receipt not confirmed by this release status' : 'Transaction scope'}</strong>
          <p>{status?.creatorLaunchesEnabled
            ? 'New here? Connect a Solana wallet, open Launch a token, prepare your creator-owned PoolConfig, review the live cost quote, pin metadata, then simulate and approve the launch in your wallet. WELP checks the confirmed mint and pool after submission. Explore lists verified pools; token pages show on-chain activity. Mainnet buys and sells are enabled for verified, non-graduated DBC pools. Original creators can claim eligible DBC trading fees only for verified, non-graduated WELP pools. WELP partner claims remain restricted to the approved single-pool admin pilot. Verified DBC PoolConfigs select DAMM v2 and specify a 50% partner / 50% creator permanent-lock allocation. Meteora’s published standard WSOL keeper rule lists a 10 SOL threshold; WELP’s custom Blitz/Titan thresholds do not match that row, and other conditional keeper eligibility has not been verified. This does not turn off the on-chain destination, but automatic migration must not be promised. WELP manual migration submission and DAMM v2 position-fee claims are not enabled; actual Mainnet position NFTs and escrow locks remain unverified. Devnet migration evidence applies only to its tested pool.'
            : 'This status page is read-only. Check the current API response for the enabled transaction scope; no wallet transaction is authorized here.'}</p>
        </div>
      </section>
      <nav className="wl-status-resource-links" aria-label="Related system pages">
        {status?.creatorLaunchesEnabled ? <Link href="/launch" className="wl-status-launch-link">Launch a token <ArrowUpRight size={14} /></Link> : null}
        <Link href="/devnet-evidence">Review public Devnet test records <ArrowUpRight size={14} /></Link>
        <Link href="/liquidity">Inspect liquidity and lock evidence <ArrowUpRight size={14} /></Link>
      </nav>
    </main>
  );
}
