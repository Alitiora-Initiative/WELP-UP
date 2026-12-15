'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import './launchpad-rewards.css';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { claimWelpPoolFee } from '@/lib/launchpad/browser-transactions';
import type { MeteoraWallet, MeteoraWalletAccount } from '@/lib/meteora-wallet';
import { ACTIVE_CLUSTER, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

type PoolFee = {
  baseMint: string;
  poolAddress: string;
  creator: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  partnerFeeClaimer: string;
  creatorQuoteFeeRaw: string;
  partnerQuoteFeeRaw: string;
  protocolQuoteFeeRaw: string;
  totalTradingQuoteFeeRaw: string;
  migrated: boolean;
};

type Feed = {
  state?: string;
  error?: string;
  total?: number;
  truncated?: boolean;
  new?: PoolFee[];
  graduating?: PoolFee[];
  graduated?: PoolFee[];
  tiers?: Array<{ tier: 'blitz' | 'titan'; partnerFeeClaimer: string; configAddress: string }>;
  updatedAt?: string;
};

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

function retryDelayMs(value: string | null): number {
  if (!value?.trim()) return 60_000;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1_000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : 60_000;
}


export function LaunchpadRewards() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState('');
  const connected = useConnectedWallet(client);
  const [claiming, setClaiming] = useState('');
  const [claimError, setClaimError] = useState('');
  const [claimReceipt, setClaimReceipt] = useState<{ mint: string; type: 'creator' | 'partner'; signature: string; explorerUrl: string } | null>(null);
  const nextRefreshAllowedAt = useRef(0);
  const walletAddress = connected?.account.address ?? '';
  const walletSession = connected ? {
    wallet: connected.wallet as unknown as MeteoraWallet,
    account: connected.account as unknown as MeteoraWalletAccount,
    chain: ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet',
  } : null;

  const refresh = useCallback(async () => {
    if (Date.now() < nextRefreshAllowedAt.current) return;
    try {
      const response = await fetch('/api/pools', { cache: 'default' });
      const responseText = await response.text();
      let result: Feed;
      try {
        if (!responseText.trim()) throw new Error('empty response');
        result = JSON.parse(responseText) as Feed;
      } catch {
        throw new Error(`Fee telemetry returned an invalid response (HTTP ${response.status}).`);
      }
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500) {
          const cooldown = Math.max(60_000, retryDelayMs(response.headers.get('Retry-After')));
          nextRefreshAllowedAt.current = Date.now() + cooldown;
          setError('Solana RPC is busy. Keeping the last verified fee data and retrying after ' + Math.ceil(cooldown / 1_000) + ' seconds.');
        } else {
          setError(result.error || 'Fee telemetry unavailable.');
        }
        return;
      }
      nextRefreshAllowedAt.current = 0;
      setFeed(result);
      setError(result.state === 'not_configured' ? '' : (result.error || ''));
      setUpdated(new Date().toLocaleTimeString());
    } catch (caught) {
      nextRefreshAllowedAt.current = Date.now() + 60_000;
      setError(caught instanceof Error ? caught.message : 'Could not read DBC fee accounts. Retrying in 60 seconds.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    // Respect RPC cooldowns and avoid repeatedly querying the shared endpoint.
    const interval = window.setInterval(() => {
      if (Date.now() >= nextRefreshAllowedAt.current) void refresh();
    }, 60_000);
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

  async function claim(pool: PoolFee, claimType: 'creator' | 'partner') {
    setClaimError('');
    setClaimReceipt(null);
    if (!walletSession) {
      setClaimError('Connect the wallet that is recorded as this pool creator or partner fee claimer.');
      return;
    }
    const key = pool.baseMint + ':' + claimType;
    setClaiming(key);
    try {
      const receipt = await claimWelpPoolFee(walletSession, {
        poolAddress: pool.poolAddress,
        claimType,
      });
      setClaimReceipt({ mint: pool.baseMint, type: claimType, ...receipt });
      await refresh();
    } catch (caught) {
      setClaimError(caught instanceof Error ? caught.message : 'The fee claim could not be submitted.');
    } finally {
      setClaiming('');
    }
  }

  function canClaim(pool: PoolFee, type: 'creator' | 'partner') {
    if (!walletAddress || ACTIVE_CLUSTER !== 'devnet' || pool.migrated) return false;
    if (type === 'creator') return pool.creator === walletAddress;
    return pool.partnerFeeClaimer === walletAddress;
  }

  return (
    <main className="wl-rewards-page">
      <div className="wl-rewards-head"><div><div className="wl-rewards-eyebrow">DBC / FEE TELEMETRY</div><h1>Creator & <span>partner fees.</span></h1><p>Accrued DBC creator, WELP partner and protocol fees are read from live Meteora pool accounts across Blitz and Titan. Claims are signed by the matching wallet; graduated DAMM v2 LP fees remain a separate release gate.</p></div><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} /> Refresh</button></div>
      {walletAddress === PARTNER_FEE_CLAIMER ? <Link className="wl-admin-link" href="/admin">Partner administration <ArrowUpRight size={14} /></Link> : null}
      {error ? <div className="wl-rewards-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? <div className="wl-rewards-error">The public PoolConfig address is empty; no fee accounts can be discovered yet.</div> : null}
      <section className="wl-rewards-summary">
        <div><small>CREATOR FEES ACCRUED</small><strong>{sol(creator)} SOL</strong><span>From creatorQuoteFee in on-chain pool state</span></div>
        <div><small>PARTNER FEES ACCRUED</small><strong>{sol(partner)} SOL</strong><span>From partnerQuoteFee in on-chain pool state</span></div>
        <div><small>PROTOCOL FEES</small><strong>{sol(protocol)} SOL</strong><span>Protocol share; not partner claimable</span></div>
        <div><small>DBC TRADING FEES</small><strong>{sol(total)} SOL</strong><span>Lifetime DBC partner/creator fee metric (net of protocol share)</span></div>
      </section>
      <section className="wl-reward-actions">
        <article><div><Wallet size={17} /><span>CREATOR CLAIM</span></div><h2>Creator wallet rewards</h2><p>Connect the wallet that created a coin. It can claim that pool’s accrued DBC creator share, provided the pool has not graduated.</p><p className="wl-claim-status">{walletAddress ? 'Connected ' + short(walletAddress) : 'Connect a Solana wallet from the top navigation.'}</p></article>
        <article><div><Wallet size={17} /><span>PARTNER CLAIM</span></div><h2>WELP partner rewards</h2><p>Only the public partner fee-claimer address encoded in each pool’s immutable PoolConfig can claim the WELP share. No private key is stored by WELP.</p><p className="wl-claim-status">{ACTIVE_CLUSTER === 'devnet' ? 'Devnet claims only · wallet approval required' : 'Mainnet claims remain disabled until the Mainnet release milestone.'}</p></article>
      </section>
      {claimError ? <div className="wl-rewards-error" role="alert">{claimError}</div> : null}
      {claimReceipt ? <div className="wl-claim-status">Confirmed {claimReceipt.type} fee claim for {short(claimReceipt.mint)}. <a href={claimReceipt.explorerUrl} target="_blank" rel="noreferrer">View transaction</a></div> : null}
      {feed?.truncated ? <div className="wl-rewards-error">Fee totals are limited to the first 250 discovered pools. The RPC discovery endpoint returned a truncated pool list; totals below are partial.</div> : null}
      <section className="wl-reward-pools">
        <div className="wl-reward-section-head"><div><span>ON-CHAIN FEE DETAIL</span><h2>Pools and accrued SOL</h2></div><small>{pools.length} pools · updated {updated || '—'}</small></div>
        {pools.length ? pools.map((pool) => (
          <div className="wl-reward-pool-row" key={pool.baseMint}>
            <div><strong>{short(pool.baseMint)}</strong><small>{pool.launchTier.toUpperCase()} · {pool.migrated ? 'DAMM v2 migrated' : 'DBC curve'}</small></div>
            <div><small>CREATOR</small><b>{sol(BigInt(pool.creatorQuoteFeeRaw))} SOL</b></div>
            <div><small>PARTNER</small><b>{sol(BigInt(pool.partnerQuoteFeeRaw))} SOL</b></div>
            <div className="wl-reward-pool-controls">
              {canClaim(pool, 'creator') && BigInt(pool.creatorQuoteFeeRaw) > 0n ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'creator')}>{claiming === pool.baseMint + ':creator' ? 'Claiming…' : 'Claim creator'}</button> : null}
              {canClaim(pool, 'partner') && BigInt(pool.partnerQuoteFeeRaw) > 0n ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'partner')}>{claiming === pool.baseMint + ':partner' ? 'Claiming…' : 'Claim partner'}</button> : null}
              {pool.migrated ? <small>DBC claims unavailable after migration</small> : null}
              {!pool.migrated && !canClaim(pool, 'creator') && !canClaim(pool, 'partner') ? <small>Connect the recorded fee owner</small> : null}
              <Link href={'/token/' + pool.baseMint} aria-label="Open token details"><ArrowUpRight size={14} /></Link>
            </div>
          </div>
        )) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : 'No verified fee-bearing pools were returned by RPC.'}</div>}
      </section>
      <p className="wl-rewards-note">Claims are currently available only for ungraduated DBC pools on Devnet and only to the on-chain creator or partner fee-claimer wallet. DAMM v2 LP fee collection and Mainnet claims remain disabled until their separate verification steps pass.</p>
    </main>
  );
}
