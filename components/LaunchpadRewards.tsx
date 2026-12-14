'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import './launchpad-rewards.css';

type PoolFee = {
  baseMint: string;
  creatorQuoteFeeRaw: string;
  partnerQuoteFeeRaw: string;
  protocolQuoteFeeRaw: string;
  totalTradingQuoteFeeRaw: string;
  migrated: boolean;
};

type Feed = { state?: string; error?: string; total?: number; truncated?: boolean; new?: PoolFee[]; graduating?: PoolFee[]; graduated?: PoolFee[]; updatedAt?: string };

function sum(values: PoolFee[], field: keyof PoolFee) {
  return values.reduce((total, pool) => total + BigInt(String(pool[field] ?? '0')), 0n);
}

function sol(raw: bigint) {
  const whole = raw / 1_000_000_000n;
  const fraction = (raw % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function short(value: string) {
  return value.slice(0, 6) + '…' + value.slice(-5);
}

export function LaunchpadRewards() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState('');

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/pools', { cache: 'no-store' });
      const result = await response.json() as Feed;
      setFeed(result);
      setError(response.ok || result.state === 'not_configured' ? '' : (result.error || 'Fee telemetry unavailable.'));
      setUpdated(new Date().toLocaleTimeString());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read DBC fee accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    const interval = window.setInterval(() => { void refresh(); }, 15_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [refresh]);

  const pools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const creator = sum(pools, 'creatorQuoteFeeRaw');
  const partner = sum(pools, 'partnerQuoteFeeRaw');
  const protocol = sum(pools, 'protocolQuoteFeeRaw');
  const total = sum(pools, 'totalTradingQuoteFeeRaw');

  return (
    <main className="wl-rewards-page">
      <div className="wl-rewards-head"><div><div className="wl-rewards-eyebrow">DBC / FEE TELEMETRY</div><h1>Creator & <span>partner fees.</span></h1><p>Accrued creator, partner and protocol fees are read from live DBC pool accounts. Values are not estimated and no demo claim history is shown.</p></div><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} /> Refresh</button></div>
      {error ? <div className="wl-rewards-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? <div className="wl-rewards-error">The public PoolConfig address is empty; no fee accounts can be discovered yet.</div> : null}
      <section className="wl-rewards-summary">
        <div><small>CREATOR FEES ACCRUED</small><strong>{sol(creator)} SOL</strong><span>From creatorQuoteFee in on-chain pool state</span></div>
        <div><small>PARTNER FEES ACCRUED</small><strong>{sol(partner)} SOL</strong><span>From partnerQuoteFee in on-chain pool state</span></div>
        <div><small>PROTOCOL FEES</small><strong>{sol(protocol)} SOL</strong><span>Protocol share; not partner claimable</span></div>
        <div><small>LP FEES TOTAL</small><strong>{sol(total)} SOL</strong><span>Lifetime DBC partner/creator fee metric (net of protocol share)</span></div>
      </section>
      <section className="wl-reward-actions">
        <article><div><Wallet size={17} /><span>CREATOR CLAIM</span></div><h2>Claim your coin fees</h2><p>Creator fee balances are visible here. Claim transactions are not enabled in the public app yet.</p><p className="wl-claim-status">Read-only. No wallet approval will be requested.</p></article>
        <article><div><Wallet size={17} /><span>PARTNER CLAIM</span></div><h2>Partner fee collection</h2><p>Partner fee balances are visible here. Only the fee-claimer configured in the PoolConfig can claim them, and claim transactions are not enabled in the public app yet.</p><p className="wl-claim-status">Read-only. No wallet approval will be requested.</p></article>
      </section>
      {feed?.truncated ? <div className="wl-rewards-error">Fee totals are limited to the first 250 discovered pools. The RPC discovery endpoint returned a truncated pool list; totals below are partial.</div> : null}
      <section className="wl-reward-pools">
        <div className="wl-reward-section-head"><div><span>ON-CHAIN FEE DETAIL</span><h2>Pools and accrued SOL</h2></div><small>{pools.length} pools · updated {updated || '—'}</small></div>
        {pools.length ? pools.map((pool) => (
          <div className="wl-reward-pool-row" key={pool.baseMint}>
            <div><strong>{short(pool.baseMint)}</strong><small>{pool.migrated ? 'DAMM v2 migrated' : 'DBC curve'}</small></div>
            <div><small>CREATOR</small><b>{sol(BigInt(pool.creatorQuoteFeeRaw))} SOL</b></div>
            <div><small>PARTNER</small><b>{sol(BigInt(pool.partnerQuoteFeeRaw))} SOL</b></div>
            <Link href={'/token/' + pool.baseMint} aria-label="Open token details"><ArrowUpRight size={14} /></Link>
          </div>
        )) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : 'No verified fee-bearing pools were returned by RPC.'}</div>}
      </section>
      <p className="wl-rewards-note">Fee balances shown here are accrued in DBC pool accounts, not proof that a claim can be submitted. All claim actions remain disabled until the SDK dependency audit passes and claim simulations are verified on Devnet.</p>
    </main>
  );
}
