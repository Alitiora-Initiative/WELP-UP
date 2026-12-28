'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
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
  creatorTradingFeePercentage: number;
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
  pagination?: { complete?: boolean; configDiscoveryComplete?: boolean };
  updatedAt?: string;
};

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
  const [feedStale, setFeedStale] = useState(false);
  const refreshInFlight = useRef(false);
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

  const refresh = useCallback(async (force = false) => {
    if (refreshInFlight.current || (!force && Date.now() < nextRefreshAllowedAt)) return;
    refreshInFlight.current = true;
    setLoading(true);
    setFeedStale(true);
    try {
      // A unique fresh query bypasses CDN-cached pool snapshots for
      // money-related balances and claim-state decisions.
      const response = await fetch('/api/pools?fresh=1', { cache: 'no-store' });
      const responseText = await response.text();
      let result: Feed;
      try {
        if (!responseText.trim()) throw new Error('empty response');
        result = JSON.parse(responseText) as Feed;
      } catch {
        throw new Error(`Fee telemetry returned an invalid response (HTTP ${response.status}).`);
      }
      if (!response.ok) {
        const cooldown = Math.max(60_000, retryDelayMs(response.headers.get('Retry-After')));
        setNextRefreshAllowedAt(Date.now() + cooldown);
        setFeedStale(true);
        setError(response.status === 429 || response.status >= 500
          ? 'Live Solana fee data could not be refreshed. The last snapshot is marked stale and all claim actions are hidden until a complete scan succeeds.'
          : (result.error || 'Fee telemetry unavailable. The last snapshot is marked stale.'));
        return;
      }
      setNextRefreshAllowedAt(0);
      setFeed(result);
      const complete = result.state === 'operational'
        && result.pagination?.complete === true
        && result.pagination?.configDiscoveryComplete === true;
      setFeedStale(!complete);
      setError(complete ? '' : (result.error || 'Mainnet pool discovery is incomplete. Fee totals and claim actions are withheld.'));
      setUpdated(result.updatedAt ? new Date(result.updatedAt).toLocaleTimeString() : new Date().toLocaleTimeString());
    } catch (caught) {
      setNextRefreshAllowedAt(Date.now() + 60_000);
      setFeedStale(true);
      setError((caught instanceof Error ? caught.message : 'Could not read DBC fee accounts.')
        + ' The last snapshot is marked stale and claim actions are hidden until a complete scan succeeds.');
    } finally {
      refreshInFlight.current = false;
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
  const feedComplete = !feedStale && feed?.state === 'operational'
    && feed.pagination?.complete === true
    && feed.pagination?.configDiscoveryComplete === true;
  const platformLedger = useMemo(() => {
    let launchEarned = 0n;
    let launchClaimed = 0n;
    let launchAwaiting = 0n;
    let meteoraCreationShare = 0n;
    let tradingEarned = 0n;
    let tradingClaimed = 0n;
    let tradingAccrued = 0n;
    for (const pool of pools) {
      const creationFee = BigInt(pool.poolCreationFeeRaw);
      const platformCreationShare = (creationFee * 90n) / 100n;
      if (creationFee > 0n) {
        launchEarned += platformCreationShare;
        meteoraCreationShare += creationFee - platformCreationShare;
        if (pool.partnerPoolCreationFeeClaimed) launchClaimed += platformCreationShare;
        else launchAwaiting += platformCreationShare;
      }
      const totalTrading = BigInt(pool.totalTradingQuoteFeeRaw);
      const creatorTrading = (totalTrading * BigInt(Math.max(0, Math.min(100, pool.creatorTradingFeePercentage)))) / 100n;
      const partnerTrading = totalTrading - creatorTrading;
      const partnerOutstanding = BigInt(pool.partnerQuoteFeeRaw);
      tradingEarned += partnerTrading;
      tradingAccrued += partnerOutstanding;
      tradingClaimed += partnerTrading > partnerOutstanding ? partnerTrading - partnerOutstanding : 0n;
    }
    return {
      launchEarned,
      launchClaimed,
      launchAwaiting,
      meteoraCreationShare,
      tradingEarned,
      tradingClaimed,
      tradingAccrued,
      totalEarned: launchEarned + tradingEarned,
      totalClaimed: launchClaimed + tradingClaimed,
      totalOutstanding: launchAwaiting + tradingAccrued,
    };
  }, [pools]);
  const creatorLeaderboard = useMemo(() => {
    const ranking = new Map<string, { lifetime: bigint; accrued: bigint; pools: number }>();
    for (const pool of pools) {
      const percentage = BigInt(Math.max(0, Math.min(100, pool.creatorTradingFeePercentage)));
      const lifetime = (BigInt(pool.totalTradingQuoteFeeRaw) * percentage) / 100n;
      const existing = ranking.get(pool.creator) ?? { lifetime: 0n, accrued: 0n, pools: 0 };
      ranking.set(pool.creator, {
        lifetime: existing.lifetime + lifetime,
        accrued: existing.accrued + BigInt(pool.creatorQuoteFeeRaw),
        pools: existing.pools + 1,
      });
    }
    return [...ranking.entries()]
      .map(([creatorWallet, values]) => ({ creatorWallet, ...values }))
      .sort((a, b) => a.lifetime === b.lifetime ? a.creatorWallet.localeCompare(b.creatorWallet) : a.lifetime > b.lifetime ? -1 : 1)
      .slice(0, 10);
  }, [pools]);
  const myCreatorPools = useMemo(
    () => pools.filter((pool) => pool.creator === walletAddress),
    [pools, walletAddress],
  );
  const myCreatorLedger = useMemo(() => {
    let lifetime = 0n;
    let accrued = 0n;
    let availableNow = 0n;
    let graduatedAccrued = 0n;
    for (const pool of myCreatorPools) {
      const percentage = BigInt(Math.max(0, Math.min(100, pool.creatorTradingFeePercentage)));
      lifetime += (BigInt(pool.totalTradingQuoteFeeRaw) * percentage) / 100n;
      const outstanding = BigInt(pool.creatorQuoteFeeRaw);
      accrued += outstanding;
      if (pool.migrated) graduatedAccrued += outstanding;
      else availableNow += outstanding;
    }
    return {
      lifetime,
      accrued,
      claimed: lifetime > accrued ? lifetime - accrued : 0n,
      availableNow,
      graduatedAccrued,
    };
  }, [myCreatorPools]);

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
      await refresh(true);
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
      await refresh(true);
    } catch (caught) {
      setMainnetClaimDraft(null);
      setMainnetClaimMint('');
      setClaimError(caught instanceof Error ? caught.message : 'The Mainnet fee claim could not be submitted. Prepare a fresh quote before trying again.');
    } finally {
      setClaiming('');
    }
  }

  function canClaim(pool: PoolFee, type: 'creator' | 'partner' | 'partner_creation') {
    if (!feedComplete || !walletAddress) return false;
    if (ACTIVE_CLUSTER === 'devnet') {
      if (type === 'partner_creation') {
        return !pool.partnerPoolCreationFeeClaimed
          && pool.partnerFeeClaimer === walletAddress
          && BigInt(pool.poolCreationFeeRaw) > 0n;
      }
      if (pool.migrated) return false;
      if (type === 'creator') return pool.creator === walletAddress;
      return pool.partnerFeeClaimer === walletAddress;
    }
    if (ACTIVE_CLUSTER !== 'mainnet-beta') return false;
    if (type === 'partner_creation') {
      return !pool.partnerPoolCreationFeeClaimed
        && isMainnetDbcFeeClaimAllowed(pool.poolAddress, walletAddress, pool.baseMint, type)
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
      <div className="wl-rewards-head">
        <div>
          <div className="wl-rewards-eyebrow">ON-CHAIN PLATFORM ACCOUNTING</div>
          <h1>Platform & <span>creator fees.</span></h1>
          <p>Every figure below is read from verified Meteora DBC pool and PoolConfig accounts on Solana Mainnet. WELP does not maintain a separate off-chain balance or automatically move funds.</p>
        </div>
        <button type="button" onClick={() => void refresh(true)} disabled={loading}><RefreshCw size={13} /> Refresh</button>
      </div>
      {walletAddress === PARTNER_FEE_CLAIMER ? <Link className="wl-admin-link" href="/admin">Partner administration <ArrowUpRight size={14} /></Link> : null}
      {error ? <div className="wl-rewards-error" role="alert">{error}</div> : null}
      {feedStale ? <div className="wl-rewards-error" role="status">Fee figures from the previous read are stale and must not be used to make a claim decision. Claim actions return after complete on-chain discovery succeeds.</div> : null}
      {feed?.state === 'not_configured' ? <div className="wl-rewards-error">No verified Mainnet WELP PoolConfigs were returned. Fee totals are unavailable, not zero.</div> : null}
      <section className="wl-fee-ledger" aria-label="Read-only WELP platform fee ledger">
        <div className="wl-fee-ledger-heading">
          <div><span>PUBLIC · READ-ONLY · MAINNET</span><h2>WELP platform fee ledger</h2></div>
          <b>PLATFORM WALLET</b>
        </div>
        <p className="wl-fee-ledger-intro">These are WELP-owned allocations, separate from creator earnings. The configured WELP partner wallet is the only wallet authorised to claim platform fees.</p>
        <div className="wl-fee-ledger-grid">
          <article><small>PLATFORM ALLOCATIONS · LIFETIME ESTIMATE</small><strong>{feedComplete ? sol(platformLedger.totalEarned) + ' SOL' : '—'}</strong><span>Pool-creation allocation + partner DBC trading allocation</span></article>
          <article><small>CLAIMED / SETTLED · MIXED PRECISION</small><strong>{feedComplete ? sol(platformLedger.totalClaimed) + ' SOL' : '—'}</strong><span>Includes exact on-chain pool-creation claim flags plus estimated settled partner trading fees (per-swap rounding applies).</span></article>
          <article><small>LAUNCH-FEE SHARE WAITING</small><strong>{feedComplete ? sol(platformLedger.launchAwaiting) + ' SOL' : '—'}</strong><span>WELP’s 0.009 SOL allocation per eligible launch not yet claimed</span></article>
          <article><small>PLATFORM TRADING FEES ACCRUED</small><strong>{feedComplete ? sol(platformLedger.tradingAccrued) + ' SOL' : '—'}</strong><span>Current partner trading-fee balance; the configured partner wallet can claim it on every verified, non-migrated pool.</span></article>
        </div>
        <div className="wl-fee-ledger-breakdown">
          <div><span>WELP launch-fee share earned</span><b>{feedComplete ? sol(platformLedger.launchEarned) + ' SOL' : '—'}</b></div>
          <div><span>WELP launch-fee share confirmed claimed</span><b>{feedComplete ? sol(platformLedger.launchClaimed) + ' SOL' : '—'}</b></div>
          <div><span>WELP partner trading allocation · estimate</span><b>{feedComplete ? sol(platformLedger.tradingEarned) + ' SOL' : '—'}</b></div>
          <div><span>WELP partner trading fees settled · estimate</span><b>{feedComplete ? sol(platformLedger.tradingClaimed) + ' SOL' : '—'}</b></div>
          <div><span>Meteora protocol share of pool-creation fees</span><b>{feedComplete ? sol(platformLedger.meteoraCreationShare) + ' SOL' : '—'}</b></div>
          <div><span>Outstanding platform allocations (launch share + DBC trading balance)</span><b>{feedComplete ? sol(platformLedger.totalOutstanding) + ' SOL' : '—'}</b></div>
        </div>
        <div className="wl-fee-ledger-footer">
          <p>Each eligible launch fee is split on-chain: <strong>0.009 SOL to WELP</strong> and <strong>0.001 SOL to Meteora</strong>. WELP’s share stays claimable in the DBC pool until you visit this page, connect the platform wallet and approve the claim. Nothing signs or transfers in the background.</p>
          <a href={'https://explorer.solana.com/address/' + PARTNER_FEE_CLAIMER + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">View WELP platform wallet transaction history <ArrowUpRight size={13} /></a>
        </div>
        {walletAddress === PARTNER_FEE_CLAIMER
          ? <p className="wl-fee-ledger-access">Platform wallet connected: {short(PARTNER_FEE_CLAIMER)}. Claim actions for each outstanding launch-fee allocation appear in the pool list below.</p>
          : <p className="wl-fee-ledger-access">Read-only for visitors. Connect the WELP platform wallet to see its launch-fee claim actions; creator wallets cannot claim platform allocations.</p>}
      </section>
      <section className="wl-creator-ledger" aria-label="Connected creator fee ledger">
        <div className="wl-fee-ledger-heading">
          <div><span>CONNECTED WALLET · PERSONAL CREATOR RECORD</span><h2>Your creator fees</h2></div>
          <b>{walletAddress ? 'WALLET VERIFIED AGAINST POOLS' : 'CONNECT WALLET'}</b>
        </div>
        {walletAddress ? (
          <>
            <p className="wl-fee-ledger-intro">This section includes only verified pools where your connected wallet is the original on-chain creator. Your fees are separate from WELP’s platform fees.</p>
            <div className="wl-fee-ledger-grid wl-creator-ledger-grid">
              <article><small>YOUR CREATOR FEE ALLOCATION · LIFETIME ESTIMATE</small><strong>{feedComplete ? sol(myCreatorLedger.lifetime) + ' SOL' : '—'}</strong><span>Calculated from cumulative on-chain DBC trading fees and each PoolConfig creator split</span></article>
              <article><small>YOUR CREATOR FEES SETTLED · ESTIMATE</small><strong>{feedComplete ? sol(myCreatorLedger.claimed) + ' SOL' : '—'}</strong><span>Estimated from cumulative DBC trading-fee metrics less current accrual. Meteora floors the creator split per swap, so this is not an event-by-event claim total.</span></article>
              <article><small>AVAILABLE TO CLAIM NOW</small><strong>{feedComplete ? sol(myCreatorLedger.availableNow) + ' SOL' : '—'}</strong><span>Accrued creator fees for DBC pools that have not graduated</span></article>
              <article><small>ACCRUED AFTER GRADUATION</small><strong>{feedComplete ? sol(myCreatorLedger.graduatedAccrued) + ' SOL' : '—'}</strong><span>Still visible on the DBC record; DBC claims are disabled after migration</span></article>
            </div>
            <div className="wl-fee-ledger-footer">
              <p>{myCreatorPools.length} verified creator pool(s). You can claim only each pool’s creator allocation; the server checks the original on-chain creator and exact SDK-built transaction.</p>
              <a href={'https://explorer.solana.com/address/' + walletAddress + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">View your complete on-chain transaction history <ArrowUpRight size={13} /></a>
            </div>
          </>
        ) : <p className="wl-fee-ledger-intro">Connect your Solana wallet. WELP will match it against the original creator address recorded on each verified pool and show only your creator fee totals and claim actions.</p>}
      </section>
      <section className="wl-creator-leaderboard" aria-label="All-time WELP creator fee leaderboard">
        <div className="wl-fee-ledger-heading">
          <div><span>PUBLIC ON-CHAIN RANKING</span><h2>Top creators · estimated lifetime fee allocation</h2></div>
          <b>{creatorLeaderboard.length} CREATORS</b>
        </div>
        <p className="wl-fee-ledger-intro">Ranked by estimated creator allocations from verified on-chain lifetime trading-fee metrics. Meteora floors creator shares per swap, so aggregate lifetime splits are estimates; launch fees paid to WELP are excluded.</p>
        {feedComplete && creatorLeaderboard.length ? (
          <div className="wl-creator-leaderboard-list">
            {creatorLeaderboard.map((entry, index) => (
              <div className="wl-creator-leaderboard-row" key={entry.creatorWallet}>
                <b>#{index + 1}</b>
                <span><strong>{short(entry.creatorWallet)}</strong><small>{entry.pools} verified pool{entry.pools === 1 ? '' : 's'}</small></span>
                <strong>{sol(entry.lifetime)} SOL</strong>
                <a href={'https://explorer.solana.com/address/' + entry.creatorWallet + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer" aria-label={'View creator ' + short(entry.creatorWallet) + ' on Solana Explorer'}><ArrowUpRight size={14} /></a>
              </div>
            ))}
          </div>
        ) : <div className="wl-rewards-empty">{loading ? 'Reading verified creator fee records…' : feedComplete ? 'No verified creator fee records are available.' : 'Lifetime rankings are withheld until complete on-chain pool discovery succeeds.'}</div>}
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
                <small>CREATOR ALLOCATION · ESTIMATE</small>
                <b>{feedComplete ? sol((BigInt(pool.totalTradingQuoteFeeRaw) * BigInt(Math.max(0, Math.min(100, pool.creatorTradingFeePercentage)))) / 100n) + ' SOL' : '—'}</b>
                <span>{pool.creatorTradingFeePercentage}% of cumulative trading fees; per-swap rounding applies.</span>
              </div>
              <div>
                <small>CREATOR FEES ACCRUED</small>
                <b>{feedComplete ? sol(BigInt(pool.creatorQuoteFeeRaw)) + ' SOL' : '—'}</b>
                <span>Current unclaimed on-chain balance for the original creator wallet</span>
              </div>
              <div>
                <small>WELP PARTNER TRADING FEES ACCRUED</small>
                <b>{feedComplete ? sol(BigInt(pool.partnerQuoteFeeRaw)) + ' SOL' : '—'}</b>
                <span>Current on-chain platform trading-fee balance; separate from the launch fee.</span>
              </div>
            </div>
            <div className="wl-reward-pool-creation-fee">
              <div>
                <small>POOL-CREATION FEE (CONFIGURED)</small>
                <b>{feedComplete ? sol(BigInt(pool.poolCreationFeeRaw)) + ' SOL' : '—'}</b>
                <span>The per-pool fee set in this verified Meteora PoolConfig.</span>
              </div>
              <div>
                <small>WELP PARTNER SHARE (90%)</small>
                <b>{feedComplete ? sol((BigInt(pool.poolCreationFeeRaw) * 90n) / 100n) + ' SOL / pool' : '—'}</b>
                <span>{!feedComplete ? 'Claim status unavailable until a fresh, complete Mainnet scan succeeds.' : pool.partnerPoolCreationFeeClaimed ? 'Claim status: already claimed on-chain by the configured partner fee-claimer.' : 'Claim status: not yet claimed on-chain. This is the configured share basis, not an accrued trading-fee balance or automatic wallet payment.'}</span>
              </div>
            </div>
            <div className="wl-reward-pool-action-area">
              <div className="wl-reward-pool-actions-heading">
                <div>
                  <small>AVAILABLE CLAIM ACTIONS</small>
                  <p>Only fee claims authorized for the connected wallet are shown.</p>
                </div>
                <div className="wl-reward-pool-links">
                  <Link className="wl-reward-pool-token-link" href={'/token/' + pool.baseMint}>
                    View token details <ArrowUpRight size={14} />
                  </Link>
                  <a className="wl-reward-pool-token-link" href={'https://explorer.solana.com/address/' + pool.poolAddress + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">
                    On-chain pool history <ArrowUpRight size={14} />
                  </a>
                </div>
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
        )) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : feedComplete ? 'No verified fee-bearing pools were returned by RPC.' : 'Pool details and claim actions are withheld until complete Mainnet pool and config discovery succeeds.'}</div>}
      </section>
      <p className="wl-rewards-note">Current accrued creator and partner balances, pool-creation claim flags, and pool/config identities are read from verified Solana Mainnet accounts. Lifetime creator/partner splits and settled amounts are estimates because Meteora rounds fee shares per swap; they are not an exact claim-event ledger. Claims are available for every verified, non-migrated DBC pool to the original creator or configured WELP partner wallet, according to claim type. WELP does not store shadow balances or claim automatically. Every completed claim requires a wallet-approved confirmed transaction and a verified destination receipt. DBC claims stop after graduation; DAMM v2 position-fee claims remain a separate integration.</p>
    </main>
  );
}
