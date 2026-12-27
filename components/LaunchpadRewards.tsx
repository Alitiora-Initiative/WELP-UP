'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import './launchpad-rewards.css';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { claimWelpPoolFee } from '@/lib/launchpad/browser-transactions';
import { createMeteoraWalletSession } from '@/lib/meteora-wallet';
import { ACTIVE_CLUSTER, MAINNET_DBC_FEE_CLAIMS_ENABLED, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

type PoolFee = {
  baseMint: string;
  poolAddress: string;
  creator: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  partnerFeeClaimer: string;
  poolCreationFeeRaw: string;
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
  const [claimReceipt, setClaimReceipt] = useState<{ mint: string; type: 'creator' | 'partner' | 'partner_creation'; signature: string; explorerUrl: string } | null>(null);
  const [nextRefreshAllowedAt, setNextRefreshAllowedAt] = useState(0);
  const walletAddress = connected?.account.address ?? '';
  const walletSession = connected
    ? createMeteoraWalletSession(
        connected.wallet,
        connected.account,
        ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet',
      )
    : null;

  const refresh = useCallback(async () => {
    if (Date.now() < nextRefreshAllowedAt) return;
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
          setNextRefreshAllowedAt(Date.now() + cooldown);
          setError('Solana RPC is busy. Keeping the last verified fee data and retrying after ' + Math.ceil(cooldown / 1_000) + ' seconds.');
        } else {
          setError(result.error || 'Fee telemetry unavailable.');
        }
        return;
      }
      setNextRefreshAllowedAt(0);
      setFeed(result);
      setError(result.state === 'not_configured' ? '' : (result.error || ''));
      setUpdated(new Date().toLocaleTimeString());
    } catch (caught) {
      setNextRefreshAllowedAt(Date.now() + 60_000);
      setError(caught instanceof Error ? caught.message : 'Could not read DBC fee accounts. Retrying in 60 seconds.');
    } finally {
      setLoading(false);
    }
  }, [nextRefreshAllowedAt]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    // Respect RPC cooldowns and avoid repeatedly querying the shared endpoint.
    const interval = window.setInterval(() => {
      if (Date.now() >= nextRefreshAllowedAt) void refresh();
    }, 60_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [refresh, nextRefreshAllowedAt]);

  const pools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);
  const creator = sum(pools, 'creatorQuoteFeeRaw');
  const partner = sum(pools, 'partnerQuoteFeeRaw');
  const protocol = sum(pools, 'protocolQuoteFeeRaw');
  const total = sum(pools, 'totalTradingQuoteFeeRaw');

  async function claim(pool: PoolFee, claimType: 'creator' | 'partner' | 'partner_creation') {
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

  function canClaim(pool: PoolFee, type: 'creator' | 'partner' | 'partner_creation') {
    if (!walletAddress) return false;
    if (ACTIVE_CLUSTER !== 'devnet' && !MAINNET_DBC_FEE_CLAIMS_ENABLED) return false;
    if (type === 'partner_creation') {
      return pool.partnerFeeClaimer === walletAddress && BigInt(pool.poolCreationFeeRaw) > 0n;
    }
    if (pool.migrated) return false;
    if (type === 'creator') return pool.creator === walletAddress;
    return pool.partnerFeeClaimer === walletAddress;
  }

  return (
    <main className="wl-rewards-page">
      <div className="wl-rewards-head"><div><div className="wl-rewards-eyebrow">DBC / FEE TELEMETRY</div><h1>Creator & <span>partner fees.</span></h1><p>DBC trading fees are split 40% to the creator, 40% to WELP and 20% to Meteora. WELP also has a separate configured 90% share of each pool-creation fee; this is not part of the trading-fee total and is claimable independently of graduation where claims are enabled.</p></div><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} /> Refresh</button></div>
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
        <article><div><Wallet size={17} /><span>PARTNER CLAIM</span></div><h2>WELP partner rewards</h2><p>Only the public partner fee-claimer address encoded in each pool’s immutable PoolConfig can claim WELP’s 40% DBC trading-fee share and separate 90% pool-creation fee share. Pool-creation fees can be claimed independently of graduation; no private key is stored by WELP.</p><p className="wl-claim-status">{ACTIVE_CLUSTER === 'devnet' ? 'Devnet claims only · wallet approval required' : MAINNET_DBC_FEE_CLAIMS_ENABLED ? 'Mainnet DBC fee claims enabled after release verification' : 'Mainnet DBC fee claims disabled · read-only accrual checks only'}</p></article>
      </section>
      {claimError ? <div className="wl-rewards-error" role="alert">{claimError}</div> : null}
      {claimReceipt ? <div className="wl-claim-status">Confirmed {claimReceipt.type === 'partner_creation' ? 'partner pool-creation' : claimReceipt.type} fee claim for {short(claimReceipt.mint)}. <a href={claimReceipt.explorerUrl} target="_blank" rel="noreferrer">View transaction</a></div> : null}
      <section className="wl-reward-pools">
        <div className="wl-reward-section-head"><div><span>ON-CHAIN FEE DETAIL</span><h2>Pools and accrued SOL</h2></div><small>{pools.length} pools · updated {updated || '—'}</small></div>
        {pools.length ? pools.map((pool) => (
          <div className="wl-reward-pool-row" key={pool.baseMint}>
            <div><strong>{short(pool.baseMint)}</strong><small>{pool.launchTier.toUpperCase()} · {pool.migrated ? 'DAMM v2 migrated' : 'DBC curve'}</small></div>
            <div><small>CREATOR</small><b>{sol(BigInt(pool.creatorQuoteFeeRaw))} SOL</b></div>
            <div><small>PARTNER TRADING</small><b>{sol(BigInt(pool.partnerQuoteFeeRaw))} SOL</b><small>Configured WELP creation share: {sol((BigInt(pool.poolCreationFeeRaw) * 90n) / 100n)} SOL / pool</small></div>
            <div className="wl-reward-pool-controls">
              {canClaim(pool, 'creator') ? (
                <>
                  <button type="button" disabled={Boolean(claiming) || BigInt(pool.creatorQuoteFeeRaw) === 0n} onClick={() => void claim(pool, 'creator')}>{claiming === pool.baseMint + ':creator' ? 'Claiming…' : BigInt(pool.creatorQuoteFeeRaw) === 0n ? 'No fees to claim · 0.000000000 SOL' : 'Claim ' + sol(BigInt(pool.creatorQuoteFeeRaw)) + ' SOL'}</button>
                  {BigInt(pool.creatorQuoteFeeRaw) === 0n ? <small className="wl-claim-zero">No fees to claim yet — fees appear after trades.</small> : null}
                </>
              ) : null}
              {canClaim(pool, 'partner') ? (
                <>
                  <button type="button" disabled={Boolean(claiming) || BigInt(pool.partnerQuoteFeeRaw) === 0n} onClick={() => void claim(pool, 'partner')}>{claiming === pool.baseMint + ':partner' ? 'Claiming…' : BigInt(pool.partnerQuoteFeeRaw) === 0n ? 'No fees to claim · 0.000000000 SOL' : 'Claim ' + sol(BigInt(pool.partnerQuoteFeeRaw)) + ' SOL'}</button>
                  {BigInt(pool.partnerQuoteFeeRaw) === 0n ? <small className="wl-claim-zero">No fees to claim yet — fees appear after trades.</small> : null}
                </>
              ) : null}
              {canClaim(pool, 'partner_creation') ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'partner_creation')}>{claiming === pool.baseMint + ':partner_creation' ? 'Claiming…' : 'Claim WELP launch fee'}</button> : null}
              {pool.migrated ? <small>DBC claims unavailable after migration</small> : null}
              {!pool.migrated && !canClaim(pool, 'creator') && !canClaim(pool, 'partner') ? <small>Connect the recorded fee owner</small> : null}
              <Link href={'/token/' + pool.baseMint} aria-label="Open token details"><ArrowUpRight size={14} /></Link>
            </div>
          </div>
        )) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : 'No verified fee-bearing pools were returned by RPC.'}</div>}
      </section>
      <p className="wl-rewards-note">Mainnet DBC fee claims are enabled for verified, non-graduated pools. Connect the wallet recorded as the pool creator or partner fee-claimer to claim accrued SOL; DAMM v2 LP fee collection remains separately gated.</p>
    </main>
  );
}
