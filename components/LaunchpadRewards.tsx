'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import './launchpad-rewards.css';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import {
  claimWelpPoolFee,
  prepareWelpMainnetFeeClaim,
  submitWelpMainnetFeeClaim,
  type WelpMainnetFeeClaimDraft,
} from '@/lib/launchpad/browser-transactions';
import { createMeteoraWalletSession } from '@/lib/meteora-wallet';
import {
  ACTIVE_CLUSTER,
  MAINNET_DBC_FEE_CLAIMS_ENABLED,
  MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED,
  PARTNER_FEE_CLAIMER,
  isMainnetDbcFeeClaimAllowed,
} from '@/src/config/launchpad';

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
  partnerPoolCreationFeeClaimed: boolean;
  protocolPoolCreationFeeClaimed: boolean;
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
  const [mainnetClaimDraft, setMainnetClaimDraft] = useState<WelpMainnetFeeClaimDraft | null>(null);
  const [mainnetClaimMint, setMainnetClaimMint] = useState('');
  const [claimReceipt, setClaimReceipt] = useState<{ mint: string; type: 'creator' | 'partner' | 'partner_creation'; signature: string; explorerUrl: string; receivedSolAmount?: string } | null>(null);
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
      if (ACTIVE_CLUSTER === 'mainnet-beta') {
        if (!isMainnetDbcFeeClaimAllowed(pool.poolAddress, walletSession.account.address, pool.baseMint, claimType)) {
          throw new Error(claimType === 'creator'
            ? 'Only the original creator wallet can claim creator fees for this verified WELP coin.'
            : 'This partner-fee claim is outside the approved WELP partner claim scope. No wallet request was opened.');
        }
        const draft = await prepareWelpMainnetFeeClaim(walletSession, {
          poolAddress: pool.poolAddress,
          claimType,
        });
        setMainnetClaimMint(pool.baseMint);
        setMainnetClaimDraft(draft);
        return;
      }
      const receipt = await claimWelpPoolFee(walletSession, {
        poolAddress: pool.poolAddress,
        claimType,
      });
      setClaimReceipt({ mint: pool.baseMint, type: claimType, ...receipt });
      await refresh();
    } catch (caught) {
      setClaimError(caught instanceof Error ? caught.message : 'The fee claim could not be prepared.');
    } finally {
      setClaiming('');
    }
  }

  async function approveMainnetClaim() {
    if (!walletSession || !mainnetClaimDraft) return;
    setClaimError('');
    setClaiming(mainnetClaimDraft.poolAddress + ':' + mainnetClaimDraft.claimType);
    try {
      const receipt = await submitWelpMainnetFeeClaim(walletSession, mainnetClaimDraft);
      setClaimReceipt({
        mint: mainnetClaimMint,
        type: mainnetClaimDraft.claimType,
        signature: receipt.signature,
        explorerUrl: receipt.explorerUrl,
        receivedSolAmount: receipt.receivedSolAmount,
      });
      setMainnetClaimDraft(null);
      setMainnetClaimMint('');
      await refresh();
    } catch (caught) {
      setMainnetClaimDraft(null);
      setMainnetClaimMint('');
      setClaimError(caught instanceof Error ? caught.message : 'The Mainnet fee claim could not be submitted. Prepare a fresh quote before trying again.');
    } finally {
      setClaiming('');
    }
  }

  function canClaim(pool: PoolFee, type: 'creator' | 'partner' | 'partner_creation') {
    if (!walletAddress) return false;
    if (ACTIVE_CLUSTER === 'devnet') {
      if (type === 'partner_creation') {
        return pool.partnerFeeClaimer === walletAddress && BigInt(pool.poolCreationFeeRaw) > 0n;
      }
      if (pool.migrated) return false;
      if (type === 'creator') return pool.creator === walletAddress;
      return pool.partnerFeeClaimer === walletAddress;
    }
    if (ACTIVE_CLUSTER !== 'mainnet-beta') return false;
    if (type === 'partner_creation') {
      return isMainnetDbcFeeClaimAllowed(pool.poolAddress, walletAddress, pool.baseMint, type)
        && pool.partnerFeeClaimer === walletAddress
        && BigInt(pool.poolCreationFeeRaw) > 0n;
    }
    if (pool.migrated) return false;
    if (type === 'creator') {
      return MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED
        && isMainnetDbcFeeClaimAllowed(pool.poolAddress, walletAddress, pool.baseMint, type)
        && pool.creator === walletAddress;
    }
    return isMainnetDbcFeeClaimAllowed(pool.poolAddress, walletAddress, pool.baseMint, type)
      && pool.partnerFeeClaimer === walletAddress;
  }

  return (
    <main className="wl-rewards-page">
      <div className="wl-rewards-head"><div><div className="wl-rewards-eyebrow">DBC / FEE TELEMETRY</div><h1>Creator & <span>partner fees.</span></h1><p>DBC trading fees are separate from the pool-creation fee. Each WELP PoolConfig sets a 0.01 SOL pool-creation fee: 90% (0.009 SOL) is allocated to the configured WELP partner fee-claimer and 10% (0.001 SOL) to Meteora. The partner share is claimed separately; it is not automatically deposited into a wallet.</p></div><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} /> Refresh</button></div>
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
        <article><div><Wallet size={17} /><span>CREATOR CLAIM</span></div><h2>Creator wallet rewards</h2><p>Any connected wallet may claim only the accrued creator share for verified WELP coins where it is the original on-chain creator. DBC creator fees can be claimed while the coin remains on the DBC curve.</p><p className="wl-claim-status">{walletAddress ? 'Connected ' + short(walletAddress) : 'Connect a Solana wallet from the top navigation.'} · {MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED ? 'Mainnet creator claims enabled for verified launches' : 'Mainnet creator claims disabled'}</p></article>
        <article><div><Wallet size={17} /><span>PARTNER CLAIM</span></div><h2>WELP partner rewards</h2><p>WELP partner trading and pool-creation fees belong to the configured partner fee-claimer, not individual coin creators. They remain separately restricted; creators cannot claim WELP’s partner share.</p><p className="wl-claim-status">{ACTIVE_CLUSTER === 'devnet' ? 'Devnet partner claims · wallet approval required' : MAINNET_DBC_FEE_CLAIMS_ENABLED ? 'Mainnet partner claims enabled · wallet approval required' : 'Partner claims restricted to the existing single-pool admin pilot · wallet approval required'}</p></article>
      </section>
      {claimError ? <div className="wl-rewards-error" role="alert">{claimError}</div> : null}
      {mainnetClaimDraft ? (
        <section className="wl-claim-status" aria-label="Review Mainnet fee claim">
          <div><strong>Review fee claim before wallet approval</strong></div>
          <p>{mainnetClaimDraft.claimType.replace('_', ' ')} · {short(mainnetClaimDraft.poolAddress)}</p>
          <p>Destination wallet: <strong>{short(mainnetClaimDraft.payerAddress)}</strong></p>
          {mainnetClaimDraft.claimType === 'partner_creation' ? <p>Configured WELP partner share basis (not yet received): <strong>{mainnetClaimDraft.claimableAmountSol} SOL</strong>. The wallet is credited only after a successful, wallet-approved on-chain claim.</p> : <p>Expected trading-fee claim proceeds: <strong>{mainnetClaimDraft.claimableAmountSol} SOL</strong></p>}
          <p>Simulation source slot: {mainnetClaimDraft.costQuote.simulationSlot}</p>
          <p>Network fee: {mainnetClaimDraft.costQuote.transactionFeeSol} SOL</p>
          <p>Permanent account rent: {mainnetClaimDraft.costQuote.permanentAccountRentSol} SOL</p>
          <p>Temporary rent (returned in transaction): {mainnetClaimDraft.costQuote.temporaryRentSol} SOL</p>
          <p>Expected account refunds: {mainnetClaimDraft.costQuote.accountRefundSol} SOL</p>
          <p>Estimated net wallet debit: {mainnetClaimDraft.costQuote.netWalletDebitSol} SOL (negative means net credit)</p>
          <p>Funding gap: {mainnetClaimDraft.costQuote.fundingGapSol} SOL</p>
          <p>Quote expires at block height {mainnetClaimDraft.expiresAtBlockHeight}.</p>
          <div className="wl-reward-pool-controls">
            <button type="button" disabled={Boolean(claiming)} onClick={() => void approveMainnetClaim()}>
              {claiming ? 'Waiting for wallet…' : 'Approve claim in wallet'}
            </button>
            <button type="button" disabled={Boolean(claiming)} onClick={() => { setMainnetClaimDraft(null); setMainnetClaimMint(''); }}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}
      {claimReceipt ? <div className="wl-claim-status" role="status" aria-live="polite">Confirmed {claimReceipt.type === 'partner_creation' ? 'partner pool-creation' : claimReceipt.type} fee claim for {short(claimReceipt.mint)}{claimReceipt.receivedSolAmount ? ' · received ' + claimReceipt.receivedSolAmount + ' SOL' : ''}. <a href={claimReceipt.explorerUrl} target="_blank" rel="noreferrer">View transaction</a></div> : null}
      <section className="wl-reward-pools">
        <div className="wl-reward-section-head"><div><span>ON-CHAIN FEE DETAIL</span><h2>Pools and accrued SOL</h2></div><small>{pools.length} pools · updated {updated || '—'}</small></div>
        {pools.length ? pools.map((pool) => (
          <div className="wl-reward-pool-row" key={pool.baseMint}>
            <div className="wl-reward-pool-metrics">
              <div className="wl-reward-pool-identity">
                <small>POOL / TOKEN</small>
                <strong>{short(pool.baseMint)}</strong>
                <span>{pool.launchTier.toUpperCase()} · {pool.migrated ? 'DAMM v2 migrated' : 'DBC curve'}</span>
              </div>
              <div>
                <small>CREATOR FEES ACCRUED</small>
                <b>{sol(BigInt(pool.creatorQuoteFeeRaw))} SOL</b>
                <span>Original creator share</span>
              </div>
              <div>
                <small>WELP PARTNER TRADING FEES ACCRUED</small>
                <b>{sol(BigInt(pool.partnerQuoteFeeRaw))} SOL</b>
                <span>Accrued DBC trading fees only; excludes pool-creation fees.</span>
              </div>
            </div>
            <div className="wl-reward-pool-creation-fee">
              <div>
                <small>POOL-CREATION FEE (CONFIGURED)</small>
                <b>{sol(BigInt(pool.poolCreationFeeRaw))} SOL</b>
                <span>The per-pool fee set in this verified Meteora PoolConfig.</span>
              </div>
              <div>
                <small>WELP PARTNER SHARE (90%)</small>
                <b>{sol((BigInt(pool.poolCreationFeeRaw) * 90n) / 100n)} SOL / pool</b>
                <span>{pool.partnerPoolCreationFeeClaimed ? 'Claim status: already claimed on-chain by the configured partner fee-claimer.' : 'Claim status: not yet claimed on-chain. This is the configured share basis, not an accrued trading-fee balance or automatic wallet payment.'}</span>
              </div>
            </div>
            <div className="wl-reward-pool-action-area">
              <div className="wl-reward-pool-actions-heading">
                <div>
                  <small>AVAILABLE CLAIM ACTIONS</small>
                  <p>Only fee claims authorized for the connected wallet are shown.</p>
                </div>
                <Link className="wl-reward-pool-token-link" href={'/token/' + pool.baseMint}>
                  View token details <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="wl-reward-pool-controls">
                {canClaim(pool, 'creator') && BigInt(pool.creatorQuoteFeeRaw) > 0n ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'creator')}>{claiming === pool.baseMint + ':creator' ? 'Preparing creator claim…' : 'Claim creator trading fees'}</button> : null}
                {canClaim(pool, 'partner') && BigInt(pool.partnerQuoteFeeRaw) > 0n ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'partner')}>{claiming === pool.baseMint + ':partner' ? 'Preparing partner claim…' : 'Claim WELP partner trading fees'}</button> : null}
                {canClaim(pool, 'partner_creation') && !pool.partnerPoolCreationFeeClaimed ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'partner_creation')}>{claiming === pool.baseMint + ':partner_creation' ? 'Preparing launch-fee claim…' : 'Claim WELP pool-creation fee'}</button> : null}
                {canClaim(pool, 'partner_creation') && pool.partnerPoolCreationFeeClaimed ? <p className="wl-reward-pool-action-message">Meteora marks this pool’s WELP creation-fee share as claimed on-chain. It cannot be claimed a second time.</p> : null}
                {pool.migrated ? <p className="wl-reward-pool-action-message">DBC trading-fee claims are unavailable after migration. DAMM v2 LP fee claims use a separate integration.</p> : null}
                {!pool.migrated && !canClaim(pool, 'creator') && !canClaim(pool, 'partner') && !canClaim(pool, 'partner_creation') ? <p className="wl-reward-pool-action-message">{walletAddress ? 'No fee-claim action is available to this connected wallet for this pool.' : 'Connect the original creator wallet or approved WELP partner wallet to view eligible claim actions.'}</p> : null}
              </div>
            </div>
          </div>
        )) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : 'No verified fee-bearing pools were returned by RPC.'}</div>}
      </section>
      <p className="wl-rewards-note">Mainnet creator DBC trading-fee claims are enabled for every verified WELP launch and can only be collected by that pool’s original on-chain creator. WELP partner trading and pool-creation claims remain separately restricted. PoolConfig amounts show configured allocations, not proof of a payment; only a confirmed claim receipt proves SOL reached the destination wallet. DBC trading claims stop after graduation; DAMM v2 LP fee collection needs its own claim integration.</p>
    </main>
  );
}
