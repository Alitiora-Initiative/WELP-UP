'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import './launchpad-rewards.css';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import {
  claimWelpPoolFee,
  prepareWelpMainnetFeeClaim,
  submitWelpMainnetFeeClaim,
  inspectWelpMainnetFeeClaimSignature,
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

type MainnetClaimType = 'creator' | 'partner' | 'partner_creation';
type PendingMainnetClaim = {
  wallet: string;
  poolAddress: string;
  mint: string;
  claimType: MainnetClaimType;
  signature: string;
  expectedAmountRaw: string;
  confirmed: boolean;
  savedAt: number;
};

const PENDING_FEE_CLAIMS_KEY = 'welp.mainnet.pending-fee-claims.v1';

function claimKey(wallet: string, poolAddress: string, claimType: MainnetClaimType): string {
  return wallet + ':' + poolAddress + ':' + claimType;
}

function solToLamports(value: string): string {
  const [whole, fraction = ''] = value.split('.');
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction)) {
    throw new Error('The quoted SOL amount could not be converted to lamports.');
  }
  return (BigInt(whole) * 1_000_000_000n
    + BigInt((fraction + '000000000').slice(0, 9))).toString();
}

function isPendingMainnetClaim(value: unknown): value is PendingMainnetClaim {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return typeof item.wallet === 'string'
    && typeof item.poolAddress === 'string'
    && typeof item.mint === 'string'
    && (item.claimType === 'creator' || item.claimType === 'partner' || item.claimType === 'partner_creation')
    && typeof item.signature === 'string'
    && /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(item.signature)
    && typeof item.expectedAmountRaw === 'string'
    && /^\d+$/.test(item.expectedAmountRaw)
    && typeof item.confirmed === 'boolean'
    && typeof item.savedAt === 'number';
}

function uncertainClaimSignature(message: string): string | null {
  const uncertain = /do not retry|may have reached the solana rpc|confirmation could not be established|confirmation was still not established|inspect both signatures/i.test(message);
  if (!uncertain) return null;
  return message.match(/[1-9A-HJ-NP-Za-km-z]{80,90}/)?.[0] ?? null;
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
  const [rentAcknowledged, setRentAcknowledged] = useState(false);
  const [pendingClaims, setPendingClaims] = useState<PendingMainnetClaim[]>([]);
  const [pendingClaimsLoaded, setPendingClaimsLoaded] = useState(false);
  const [checkingPendingClaim, setCheckingPendingClaim] = useState('');
  const [nextRefreshAllowedAt, setNextRefreshAllowedAt] = useState(0);
  const walletAddress = connected?.account.address ?? '';
  const walletSession = connected
    ? createMeteoraWalletSession(
        connected.wallet,
        connected.account,
        ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet',
      )
    : null;

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(PENDING_FEE_CLAIMS_KEY);
      const parsed: unknown = stored ? JSON.parse(stored) : [];
      setPendingClaims(Array.isArray(parsed) ? parsed.filter(isPendingMainnetClaim) : []);
    } catch {
      setPendingClaims([]);
    } finally {
      setPendingClaimsLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!pendingClaimsLoaded) return;
    try {
      if (pendingClaims.length) {
        window.localStorage.setItem(PENDING_FEE_CLAIMS_KEY, JSON.stringify(pendingClaims));
      } else {
        window.localStorage.removeItem(PENDING_FEE_CLAIMS_KEY);
      }
    } catch {
      // The on-screen lock still applies for this tab if browser storage is unavailable.
    }
  }, [pendingClaims, pendingClaimsLoaded]);

  const refresh = useCallback(async (forceFresh = false) => {
    if (!forceFresh && Date.now() < nextRefreshAllowedAt) return;
    try {
      const response = await fetch(
        forceFresh ? '/api/pools?fresh=1' : '/api/pools',
        { cache: forceFresh ? 'no-store' : 'default' },
      );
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
      if (forceFresh && result.state === 'operational'
        && result.pagination?.complete === true
        && result.pagination?.configDiscoveryComplete === true) {
        const livePools = [
          ...(result.new ?? []),
          ...(result.graduating ?? []),
          ...(result.graduated ?? []),
        ];
        setPendingClaims((current) => current.filter((pending) => {
          const pool = livePools.find((item) => item.poolAddress === pending.poolAddress);
          if (!pool) return true;
          if (pending.claimType === 'partner_creation') {
            return !pool.partnerPoolCreationFeeClaimed;
          }
          const accrued = pending.claimType === 'creator'
            ? pool.creatorQuoteFeeRaw
            : pool.partnerQuoteFeeRaw;
          try {
            return BigInt(accrued) >= BigInt(pending.expectedAmountRaw);
          } catch {
            return true;
          }
        }));
      }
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
  const feedComplete = feed?.state === 'operational'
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
    if (ACTIVE_CLUSTER === 'mainnet-beta' && !pendingClaimsLoaded) {
      setClaimError('WELP is checking this browser for unresolved claim signatures. Try again after that check finishes.');
      return;
    }
    const existingPending = pendingClaims.find((item) =>
      item.wallet === walletAddress
      && item.poolAddress === pool.poolAddress
      && item.claimType === claimType,
    );
    if (existingPending) {
      setClaimError('A previous claim attempt for this pool is unresolved. Check its saved signature before preparing another claim.');
      return;
    }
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
        setRentAcknowledged(false);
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
    if (ACTIVE_CLUSTER === 'mainnet-beta' && !pendingClaimsLoaded) {
      setClaimError('WELP is still checking saved fee-claim signatures. The wallet will not be opened until that check finishes.');
      return;
    }
    const rentLamports = mainnetClaimDraft.costQuote.permanentAccountRentLamports;
    if (rentLamports > 0 && !rentAcknowledged) {
      setClaimError('Review and acknowledge the permanent token-account rent before opening your wallet.');
      return;
    }
    const existingPending = pendingClaims.find((item) =>
      item.wallet === mainnetClaimDraft.payerAddress
      && item.poolAddress === mainnetClaimDraft.poolAddress
      && item.claimType === mainnetClaimDraft.claimType,
    );
    if (existingPending) {
      setClaimError('A previous claim attempt is unresolved. Check its signature before approving another transaction.');
      return;
    }
    setClaimError('');
    setClaiming(mainnetClaimDraft.poolAddress + ':' + mainnetClaimDraft.claimType);
    try {
      const receipt = await submitWelpMainnetFeeClaim(walletSession, mainnetClaimDraft);
      const completedAttempt: PendingMainnetClaim = {
        wallet: mainnetClaimDraft.payerAddress,
        poolAddress: mainnetClaimDraft.poolAddress,
        mint: mainnetClaimMint,
        claimType: mainnetClaimDraft.claimType,
        signature: receipt.signature,
        expectedAmountRaw: solToLamports(mainnetClaimDraft.claimableAmountSol),
        confirmed: true,
        savedAt: Date.now(),
      };
      setPendingClaims((current) => [
        ...current.filter((item) => claimKey(item.wallet, item.poolAddress, item.claimType)
          !== claimKey(completedAttempt.wallet, completedAttempt.poolAddress, completedAttempt.claimType)),
        completedAttempt,
      ]);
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
      const message = caught instanceof Error
        ? caught.message
        : 'The Mainnet fee claim could not be verified.';
      const signature = uncertainClaimSignature(message);
      if (signature) {
        const pending: PendingMainnetClaim = {
          wallet: mainnetClaimDraft.payerAddress,
          poolAddress: mainnetClaimDraft.poolAddress,
          mint: mainnetClaimMint,
          claimType: mainnetClaimDraft.claimType,
          signature,
          expectedAmountRaw: solToLamports(mainnetClaimDraft.claimableAmountSol),
          confirmed: false,
          savedAt: Date.now(),
        };
        setPendingClaims((current) => [
          ...current.filter((item) => claimKey(item.wallet, item.poolAddress, item.claimType)
            !== claimKey(pending.wallet, pending.poolAddress, pending.claimType)),
          pending,
        ]);
        setClaimError(message + ' WELP has locked this pool against another claim until the signature is checked.');
      } else {
        setClaimError(message);
      }
    } finally {
      setClaiming('');
    }
  }

  async function checkPendingClaim(pending: PendingMainnetClaim) {
    const key = claimKey(pending.wallet, pending.poolAddress, pending.claimType);
    setCheckingPendingClaim(key);
    setClaimError('');
    try {
      const status = await inspectWelpMainnetFeeClaimSignature(pending.signature, {
        payerAddress: pending.wallet,
        poolAddress: pending.poolAddress,
        claimType: pending.claimType,
      });
      if (status.state === 'confirmed') {
        setPendingClaims((current) => current.filter((item) => item.signature !== pending.signature));
        setClaimError('The saved signature is confirmed on Solana. WELP removed the retry lock and is refreshing the pool balance.');
        await refresh(true);
      } else if (status.state === 'failed') {
        setPendingClaims((current) => current.filter((item) => item.signature !== pending.signature));
        setClaimError('The saved transaction failed on-chain (' + status.message + '). No fee claim was completed. WELP is refreshing the pool before another quote.');
        await refresh(true);
      } else if (status.state === 'pending') {
        setClaimError('This signature is still pending. Do not submit another claim. Check again shortly.');
      } else {
        setClaimError('The RPC cannot find this signature in transaction history yet. The retry lock remains active; inspect the Explorer record before taking further action.');
      }
    } catch (caught) {
      setClaimError(caught instanceof Error
        ? 'Could not verify the saved signature. The retry lock remains active. ' + caught.message
        : 'Could not verify the saved signature. The retry lock remains active.');
    } finally {
      setCheckingPendingClaim('');
    }
  }

  function pendingClaimNotice(pending: PendingMainnetClaim) {
    const key = claimKey(pending.wallet, pending.poolAddress, pending.claimType);
    return (
      <div className="wl-pending-fee-claim">
        <p>{pending.confirmed
          ? 'This ' + pending.claimType.replace('_', ' ') + ' claim is confirmed. WELP is waiting for the verified pool balance to catch up; do not submit it again.'
          : 'A previous ' + pending.claimType.replace('_', ' ') + ' claim has an unresolved outcome. Do not submit another claim for this pool yet.'}</p>
        <div>
          <a href={'https://explorer.solana.com/tx/' + encodeURIComponent(pending.signature) + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">
            Inspect saved transaction <ArrowUpRight size={13} />
          </a>
          <button type="button" disabled={checkingPendingClaim === key} onClick={() => void checkPendingClaim(pending)}>
            {checkingPendingClaim === key ? 'Checking signature…' : 'Check signature status'}
          </button>
        </div>
      </div>
    );
  }

  const permanentRentExceedsClaim = Boolean(
    mainnetClaimDraft
    && BigInt(mainnetClaimDraft.costQuote.permanentAccountRentLamports)
      > BigInt(solToLamports(mainnetClaimDraft.claimableAmountSol)),
  );

  function canClaim(pool: PoolFee, type: 'creator' | 'partner' | 'partner_creation') {
    if (!walletAddress) return false;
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
      {feed?.state === 'not_configured' ? <div className="wl-rewards-error">No verified Mainnet WELP PoolConfigs were returned. Fee totals are unavailable, not zero.</div> : null}
      <section className="wl-fee-ledger" aria-label="Read-only WELP platform fee ledger">
        <div className="wl-fee-ledger-heading">
          <div><span>PUBLIC · READ-ONLY · MAINNET</span><h2>WELP platform fee ledger</h2></div>
          <b>PLATFORM WALLET</b>
        </div>
        <p className="wl-fee-ledger-intro">These are WELP-owned allocations. They never belong to an individual token creator. The WELP partner wallet is the only authorised claim wallet.</p>
        <div className="wl-fee-ledger-grid">
          <article><small>PLATFORM FEES EARNED · ALL TIME</small><strong>{feedComplete ? sol(platformLedger.totalEarned) + ' SOL' : '—'}</strong><span>Confirmed WELP launch-fee allocations plus lifetime partner trading-fee allocations</span></article>
          <article><small>PLATFORM FEES CLAIMED · ALL TIME</small><strong>{feedComplete ? sol(platformLedger.totalClaimed) + ' SOL' : '—'}</strong><span>Launch-fee claim flags plus lifetime trading fees less the current on-chain trading balance</span></article>
          <article><small>UNCLAIMED WELP LAUNCH-FEE SHARE</small><strong>{feedComplete ? sol(platformLedger.launchAwaiting) + ' SOL' : '—'}</strong><span>{feedComplete && platformLedger.launchAwaiting === 0n ? 'All verified WELP launch-fee shares are marked claimed on-chain.' : 'WELP’s 0.009 SOL allocation per eligible launch that remains unclaimed.'}</span></article>
          <article><small>PLATFORM TRADING FEES ACCRUED</small><strong>{feedComplete ? sol(platformLedger.tradingAccrued) + ' SOL' : '—'}</strong><span>Remaining on-chain DBC partner trading-fee balance; claims are separately restricted</span></article>
        </div>
        <div className="wl-fee-ledger-breakdown">
          <div><span>WELP launch-fee share earned</span><b>{feedComplete ? sol(platformLedger.launchEarned) + ' SOL' : '—'}</b></div>
          <div><span>WELP launch-fee share confirmed claimed</span><b>{feedComplete ? sol(platformLedger.launchClaimed) + ' SOL' : '—'}</b></div>
          <div><span>WELP partner trading fees earned lifetime</span><b>{feedComplete ? sol(platformLedger.tradingEarned) + ' SOL' : '—'}</b></div>
          <div><span>WELP partner trading fees accounted as claimed</span><b>{feedComplete ? sol(platformLedger.tradingClaimed) + ' SOL' : '—'}</b></div>
          <div><span>Meteora protocol share of pool-creation fees</span><b>{feedComplete ? sol(platformLedger.meteoraCreationShare) + ' SOL' : '—'}</b></div>
          <div><span>Unclaimed platform allocations, including restricted trading fees</span><b>{feedComplete ? sol(platformLedger.totalOutstanding) + ' SOL' : '—'}</b></div>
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
              <article><small>YOUR CREATOR EARNINGS · ALL TIME</small><strong>{feedComplete ? sol(myCreatorLedger.lifetime) + ' SOL' : '—'}</strong><span>Calculated from cumulative on-chain DBC trading fees and each PoolConfig creator split</span></article>
              <article><small>YOUR CREATOR FEES ALREADY CLAIMED</small><strong>{feedComplete ? sol(myCreatorLedger.claimed) + ' SOL' : '—'}</strong><span>Lifetime creator allocation less the remaining accrued creator balance</span></article>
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
          <div><span>PUBLIC ON-CHAIN RANKING</span><h2>Top creators · all-time fees earned</h2></div>
          <b>{creatorLeaderboard.length} CREATORS</b>
        </div>
        <p className="wl-fee-ledger-intro">Ranked by each creator’s cumulative DBC trading-fee allocation, calculated from verified on-chain pool metrics. Unclaimed balances are included in lifetime earnings; launch fees paid to WELP are excluded.</p>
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
          <p>Permanent account rent total: <strong>{mainnetClaimDraft.costQuote.permanentAccountRentSol} SOL</strong></p>
          {mainnetClaimDraft.costQuote.permanentAccounts.length ? (
            <div className="wl-claim-account-costs">
              <strong>Accounts that will keep rent after this transaction</strong>
              {mainnetClaimDraft.costQuote.permanentAccounts.map((account) => (
                <div key={account.address}>
                  <span>{account.label}</span>
                  <b>{account.rentSol} SOL</b>
                  <small>{short(account.address)}</small>
                </div>
              ))}
            </div>
          ) : null}
          {mainnetClaimDraft.costQuote.permanentAccountRentLamports > 0 ? (
            <div className="wl-claim-rent-warning">
              <strong>Important: this is account rent, not a WELP or Meteora fee.</strong>
              <p>Your wallet funds the token account shown above. That SOL stays locked in the account on-chain; it is not automatically returned by this claim. The account can be reused for later activity.</p>
              {permanentRentExceedsClaim ? (
                <p className="wl-claim-rent-disparity">This account rent is greater than the fee proceeds you are claiming. Your spendable SOL balance is expected to decrease by the amount shown below. Consider cancelling and waiting until the account already exists or more fees have accrued.</p>
              ) : null}
              <label>
                <input type="checkbox" checked={rentAcknowledged} onChange={(event) => setRentAcknowledged(event.target.checked)} />
                {permanentRentExceedsClaim
                  ? 'I understand the permanent account rent exceeds the claim proceeds and still want to continue.'
                  : 'I understand that ' + mainnetClaimDraft.costQuote.permanentAccountRentSol + ' SOL will remain in the new account and reduce my spendable SOL balance.'}
              </label>
            </div>
          ) : null}
          <p>Temporary rent: {mainnetClaimDraft.costQuote.temporaryRentSol} SOL. This is funded during the transaction and returned when the temporary wrapped-SOL account closes; it is not an additional permanent cost.</p>
          <p>Expected account refunds: {mainnetClaimDraft.costQuote.accountRefundSol} SOL</p>
          <p>Estimated change in spendable SOL: {BigInt(mainnetClaimDraft.costQuote.netWalletDebitLamports) > 0n
            ? '-' + sol(BigInt(mainnetClaimDraft.costQuote.netWalletDebitLamports)) + ' SOL'
            : '+' + sol(-BigInt(mainnetClaimDraft.costQuote.netWalletDebitLamports)) + ' SOL'}</p>
          <p>Funding gap: {mainnetClaimDraft.costQuote.fundingGapSol} SOL</p>
          <p>Quote expires at block height {mainnetClaimDraft.expiresAtBlockHeight}.</p>
          <div className="wl-reward-pool-controls">
            <button
              type="button"
              disabled={Boolean(claiming) || (mainnetClaimDraft.costQuote.permanentAccountRentLamports > 0 && !rentAcknowledged)}
              onClick={() => void approveMainnetClaim()}
            >
              {claiming ? 'Waiting for wallet…' : 'Approve claim in wallet'}
            </button>
            <button type="button" disabled={Boolean(claiming)} onClick={() => { setMainnetClaimDraft(null); setMainnetClaimMint(''); setRentAcknowledged(false); }}>
              Cancel
            </button>
          </div>
        </section>
      ) : null}
      {claimReceipt ? <div className="wl-claim-status" role="status" aria-live="polite">Confirmed {claimReceipt.type === 'partner_creation' ? 'partner pool-creation' : claimReceipt.type} fee claim for {short(claimReceipt.mint)}{claimReceipt.receivedSolAmount ? ' · received ' + claimReceipt.receivedSolAmount + ' SOL' : ''}. <a href={claimReceipt.explorerUrl} target="_blank" rel="noreferrer">View transaction</a></div> : null}
      <section className="wl-reward-pools">
        <div className="wl-reward-section-head"><div><span>ON-CHAIN FEE DETAIL</span><h2>Pools and accrued SOL</h2></div><small>{pools.length} pools · updated {updated || '—'}</small></div>
        {pools.length ? pools.map((pool) => {
          const creatorPending = pendingClaims.find((item) => item.wallet === walletAddress && item.poolAddress === pool.poolAddress && item.claimType === 'creator');
          const partnerPending = pendingClaims.find((item) => item.wallet === walletAddress && item.poolAddress === pool.poolAddress && item.claimType === 'partner');
          const creationPending = pendingClaims.find((item) => item.wallet === walletAddress && item.poolAddress === pool.poolAddress && item.claimType === 'partner_creation');
          return (
          <div className="wl-reward-pool-row" key={pool.baseMint}>
            <div className="wl-reward-pool-metrics">
              <div className="wl-reward-pool-identity">
                <small>POOL / TOKEN</small>
                <strong>{short(pool.baseMint)}</strong>
                <span>{pool.launchTier.toUpperCase()} · {pool.migrated ? 'DAMM v2 migrated' : 'DBC curve'}</span>
              </div>
              <div>
                <small>CREATOR EARNED · ALL TIME</small>
                <b>{sol((BigInt(pool.totalTradingQuoteFeeRaw) * BigInt(Math.max(0, Math.min(100, pool.creatorTradingFeePercentage)))) / 100n)} SOL</b>
                <span>{pool.creatorTradingFeePercentage}% of lifetime DBC trading fees</span>
              </div>
              <div>
                <small>CREATOR FEES ACCRUED</small>
                <b>{sol(BigInt(pool.creatorQuoteFeeRaw))} SOL</b>
                <span>Unclaimed balance for the original creator wallet</span>
              </div>
              <div>
                <small>WELP PARTNER TRADING FEES ACCRUED</small>
                <b>{sol(BigInt(pool.partnerQuoteFeeRaw))} SOL</b>
                <span>Separate platform trading-fee balance; not the launch fee.</span>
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
                {creatorPending ? pendingClaimNotice(creatorPending) : canClaim(pool, 'creator') && BigInt(pool.creatorQuoteFeeRaw) > 0n ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'creator')}>{claiming === pool.baseMint + ':creator' ? 'Preparing creator claim…' : 'Claim creator trading fees'}</button> : null}
                {partnerPending ? pendingClaimNotice(partnerPending) : canClaim(pool, 'partner') && BigInt(pool.partnerQuoteFeeRaw) > 0n ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'partner')}>{claiming === pool.baseMint + ':partner' ? 'Preparing partner claim…' : 'Claim WELP partner trading fees'}</button> : null}
                {creationPending ? pendingClaimNotice(creationPending) : canClaim(pool, 'partner_creation') && !pool.partnerPoolCreationFeeClaimed ? <button type="button" disabled={Boolean(claiming)} onClick={() => void claim(pool, 'partner_creation')}>{claiming === pool.baseMint + ':partner_creation' ? 'Preparing launch-fee claim…' : 'Claim WELP pool-creation fee'}</button> : null}
                {canClaim(pool, 'partner_creation') && pool.partnerPoolCreationFeeClaimed ? <p className="wl-reward-pool-action-message">Meteora marks this pool’s WELP creation-fee share as claimed on-chain. It cannot be claimed a second time.</p> : null}
                {pool.migrated ? <p className="wl-reward-pool-action-message">DBC trading-fee claims are unavailable after migration. DAMM v2 LP fee claims use a separate integration.</p> : null}
                {!pool.migrated && !creatorPending && !partnerPending && !creationPending && !canClaim(pool, 'creator') && !canClaim(pool, 'partner') && !canClaim(pool, 'partner_creation') ? <p className="wl-reward-pool-action-message">{walletAddress ? 'No fee-claim action is available to this connected wallet for this pool.' : 'Connect the original creator wallet or approved WELP partner wallet to view eligible claim actions.'}</p> : null}
              </div>
            </div>
          </div>
        ); }) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : feedComplete ? 'No verified fee-bearing pools were returned by RPC.' : 'Pool details and claim actions are withheld until complete Mainnet pool and config discovery succeeds.'}</div>}
      </section>
      <p className="wl-rewards-note">All balances and lifetime totals come from verified Solana Mainnet pool and PoolConfig accounts. Every claim transaction is permanently recorded on Solana; the explorer links open the original wallet or pool history. The dashboard does not store a shadow balance or automatically claim. Only a confirmed transaction and destination receipt counts as a completed payment. Creator DBC claims stop after graduation; WELP partner trading-fee claims remain separately restricted; DAMM v2 position-fee claims need their own integration.</p>
    </main>
  );
}
