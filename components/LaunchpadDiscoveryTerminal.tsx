'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Clock3,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import './launchpad-terminal.css';
import { filterLaunchpadDirectory, sortLaunchpadDirectory, type LaunchpadDirectoryFilter, type LaunchpadDirectorySort } from '@/lib/launchpad-directory';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';

type Pool = {
  poolAddress: string;
  configAddress: string;
  launchTier: 'blitz' | 'titan';
  partnerFeeClaimer: string;
  creator: string;
  baseMint: string;
  tokenName: string | null;
  tokenSymbol: string | null;
  tokenImage: string | null;
  quoteReserveSol: string;
  spotPriceSol: string | null;
  spotPriceUsd: string | null;
  fdvSol: string | null;
  fdvUsd: string | null;
  supplyTokens: string | null;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  migrationProgress: number;
  poolKind: 'virtual' | 'transfer-hook';
  poolType: 'spl' | 'token-2022' | 'unknown';
  hasSwap: boolean;
  activationPoint: string;
  antiSniperActive: boolean;
  antiSniperSlotsRemaining: number;
  antiSniperSecondsEstimate: number;
  currentFeePercent: string | null;
  creatorQuoteFeeRaw: string;
  partnerQuoteFeeRaw: string;
  protocolQuoteFeeRaw: string;
  totalTradingQuoteFeeRaw: string;
};

type PoolFeed = {
  state?: string;
  error?: string;
  launchpadConfig?: {
    address?: string;
    partnerFeeClaimer?: string;
    launchTransactionsEnabled?: boolean;
    blockers?: string[];
  };
  configAddress?: string;
  partnerFeeClaimer?: string;
  migrationQuoteThresholdSol?: string;
  initialVirtualMarketCapSol?: string;
  graduationMarketCapSol?: string;
  launchpadTargets?: {
    initialVirtualMarketCapSol?: string;
    graduationMarketCapSol?: string;
    migrationQuoteThresholdSol?: string;
  };
  tiers?: Array<{
    tier: 'blitz' | 'titan';
    configAddress: string;
    verifiedConfigCount?: number;
    initialVirtualMarketCapSol: string;
    graduationMarketCapSol: string;
    migrationQuoteThresholdSol: string;
  }>;
  solUsd?: number | null;
  total?: number;
  truncated?: boolean;
  new?: Pool[];
  graduating?: Pool[];
  graduated?: Pool[];
  updatedAt?: string;
};

type DevnetCertification = {
  status: 'passed';
  network: 'devnet';
  certifiedAt: string;
  poolConfigAddress: string;
  payerAddress: string;
  token: { name: string; symbol: string; mint: string };
  poolAddress: string;
  titanPoolConfigAddress?: string;
  titanPoolAddress?: string;
  titanToken?: { name: string; symbol: string; mint: string };
  tierProfiles?: Record<string, { initialMarketCapSol: string; migrationMarketCapSol: string; migrationQuoteThresholdLamports: string; totalTokenSupply: string; tokenDecimals: number }>;
  transactions: {
    configCreation: string | null;
    titanConfigCreation?: string | null;
    createPoolAndFirstBuy: string;
    followUpBuy: string;
    sell: string;
    partnerFeeClaim: string;
    creatorFeeClaim: string;
    titanCreatePoolAndFirstBuy?: string;
    titanFollowUpBuy?: string;
    titanSell?: string;
    titanPartnerFeeClaim?: string;
    titanCreatorFeeClaim?: string;
  };
  migrationSubmitted: false;
};

type DevnetCertificationArchive = {
  schemaVersion: 1;
  certifications: DevnetCertification[];
};

function isBase58Address(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

function isBase58Signature(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(value);
}

function isDevnetCertification(value: unknown): value is DevnetCertification {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<DevnetCertification>;
  const token = record.token;
  const transactions = record.transactions;
  return record.status === 'passed'
    && record.network === 'devnet'
    && typeof record.certifiedAt === 'string'
    && isBase58Address(record.poolConfigAddress)
    && isBase58Address(record.payerAddress)
    && isBase58Address(record.poolAddress)
    && Boolean(token && typeof token.name === 'string' && typeof token.symbol === 'string' && isBase58Address(token.mint))
    && Boolean(transactions
      && (transactions.configCreation === null || isBase58Signature(transactions.configCreation))
      && isBase58Signature(transactions.createPoolAndFirstBuy)
      && isBase58Signature(transactions.followUpBuy)
      && isBase58Signature(transactions.sell)
      && isBase58Signature(transactions.partnerFeeClaim)
      && isBase58Signature(transactions.creatorFeeClaim))
    && record.migrationSubmitted === false;
}

function shortAddress(value: string) {
  return value.length > 15 ? value.slice(0, 6) + '…' + value.slice(-5) : value;
}

function usd(value: string | null) {
  if (value === null) return 'Unavailable';
  const number = Number(value);
  if (!Number.isFinite(number)) return 'Unavailable';
  return '$' + number.toLocaleString('en-US', { maximumFractionDigits: number >= 1000 ? 0 : 6 });
}

function sol(value: string | null) {
  if (value === null) return '—';
  const number = Number(value);
  return Number.isFinite(number)
    ? number.toLocaleString('en-US', { maximumFractionDigits: 4 }) + ' SOL'
    : '—';
}

function PoolCard({ pool }: { pool: Pool }) {
  const router = useRouter();
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const destination = '/token/' + pool.baseMint;

  async function copyMint(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(pool.baseMint);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    window.setTimeout(() => setCopyState('idle'), 1800);
  }

  function openToken() {
    router.push(destination);
  }

  return (
    <article
      className="wl-pool-card"
      role="link"
      tabIndex={0}
      aria-label={'Open ' + (pool.tokenName || pool.tokenSymbol || shortAddress(pool.baseMint)) + ' token details'}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('a,button')) return;
        openToken();
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          openToken();
        }
      }}
    >
      <div className="wl-pool-card-top">
        <div className="wl-pool-token-mark">
          {pool.tokenImage
            ? <Image src={pool.tokenImage} alt="" width={29} height={29} unoptimized />
            : (pool.tokenSymbol?.slice(0, 1) || '◎')}
        </div>
        <div className="wl-pool-token-name">
          <strong>{pool.tokenName || shortAddress(pool.baseMint)}</strong>
          <small>{pool.tokenSymbol ? '$' + pool.tokenSymbol : shortAddress(pool.baseMint)}</small>
        </div>
        <div className="wl-pool-card-tags">
          <span className={pool.migrated ? 'wl-pool-state is-migrated' : 'wl-pool-state'}>
            {pool.migrated ? 'DAMM v2' : 'DBC'}
          </span>
          <span className="wl-pool-tier">{pool.launchTier === 'titan' ? 'TITAN · 85 SOL' : 'BLITZ · 35 SOL'}</span>
          <span className={ACTIVE_CLUSTER === 'devnet' ? 'wl-pool-network is-devnet' : 'wl-pool-network'}>
            {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET · TEST ONLY' : 'MAINNET'}
          </span>
        </div>
      </div>

      {!pool.migrated ? (
        <div className="wl-progress-wrap">
          <div className="wl-progress-label">
            <span>Quote reserve progress</span>
            <strong>{pool.progressPercent}%</strong>
          </div>
          <div className="wl-progress-track">
            <span style={{ width: Math.min(100, pool.progressBps / 100) + '%' }} />
          </div>
        </div>
      ) : null}

      <div className="wl-pool-ca">
        <code>{shortAddress(pool.baseMint)}</code>
        <button type="button" onClick={copyMint} aria-label="Copy token contract address">
          {copyState === 'copied' ? <Check size={12} /> : <Copy size={12} />}
          {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy CA'}
        </button>
      </div>

      <div className="wl-pool-values">
        <div><small>SPOT PRICE</small><b>{usd(pool.spotPriceUsd)}</b></div>
        <div><small>FDV / TOTAL SUPPLY</small><b>{usd(pool.fdvUsd)}</b></div>
        <div><small>QUOTE RESERVE</small><b>{sol(pool.quoteReserveSol)}</b></div>
        <div>
          <small>SUPPLY</small>
          <b>{pool.supplyTokens
            ? Number(pool.supplyTokens).toLocaleString('en-US', { maximumFractionDigits: 0 })
            : 'Unavailable'}</b>
        </div>
      </div>

      <div className="wl-pool-notes">
        <span>{pool.hasSwap ? 'Trading activity observed' : 'Awaiting first swap'}</span>
        {pool.migrated
          ? <span className="wl-lock-note">LP lock verification pending</span>
          : pool.antiSniperActive
            ? <span className="wl-anti-sniper">
                Anti-sniper {pool.currentFeePercent ?? '—'}% · {pool.antiSniperSlotsRemaining} slots (~{Math.ceil(pool.antiSniperSecondsEstimate)}s)
              </span>
            : <span>{pool.poolType === 'spl' ? 'SPL curve · fee floor reached' : 'Curve · fee floor reached'}</span>}
      </div>

      <div className="wl-pool-card-actions">
        <Link href={destination} className="wl-pool-primary">
          View token details <ArrowUpRight size={13} />
        </Link>
        <a
          href={'https://solscan.io/account/' + encodeURIComponent(pool.poolAddress) + (ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '')}
          target="_blank"
          rel="noreferrer"
          aria-label="View pool on Solscan"
        >
          <ExternalLink size={14} />
        </a>
      </div>
    </article>
  );
}

function PoolColumn({
  title,
  description,
  pools,
  loading,
  empty,
  tone,
}: {
  title: string;
  description: string;
  pools: Pool[];
  loading: boolean;
  empty: string;
  tone: 'new' | 'graduating' | 'graduated';
}) {
  return (
    <section className={'wl-pool-column tone-' + tone}>
      <header>
        <div>
          <span className="wl-column-kicker">
            {tone === 'new' ? '01 / DISCOVERY' : tone === 'graduating' ? '02 / MIGRATION' : '03 / GRADUATED'}
          </span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <strong>{pools.length}</strong>
      </header>
      <div className="wl-column-cards">
        {pools.length ? pools.map((pool) => (
          <PoolCard key={pool.poolAddress} pool={pool} />
        )) : (
          <div className="wl-empty-pools">
            {loading ? <RefreshCw size={17} className="wl-spin" /> : <Activity size={18} />}
            <strong>{loading ? 'Reading Solana state' : 'No matching on-chain pools'}</strong>
            <span>{empty}</span>
          </div>
        )}
      </div>
    </section>
  );
}

export function LaunchpadDiscoveryTerminal({ directory = false, stages = false }: { directory?: boolean; stages?: boolean }) {
  const [feed, setFeed] = useState<PoolFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [refreshedAt, setRefreshedAt] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<LaunchpadDirectoryFilter>('all');
  const [directorySort, setDirectorySort] = useState<LaunchpadDirectorySort>('newest');
  const [devnetCertifications, setDevnetCertifications] = useState<DevnetCertification[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/launchpad/devnet-certifications.json', {
      cache: 'no-store',
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) return null;
      return await response.json() as Partial<DevnetCertificationArchive>;
    }).then((archive) => {
      if (!archive || archive.schemaVersion !== 1 || !Array.isArray(archive.certifications)) return;
      const verified = archive.certifications
        .filter(isDevnetCertification)
        .sort((a, b) => Date.parse(b.certifiedAt) - Date.parse(a.certifiedAt))
        .slice(0, 10);
      setDevnetCertifications(verified);
    }).catch(() => {
      // No certification record exists before the complete Stage 1 workflow passes.
    });
    return () => controller.abort();
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/pools', { cache: 'no-store' });
      const data = await response.json() as PoolFeed;
      setFeed(data);
      setError(response.ok || data.state === 'not_configured'
        ? ''
        : (data.error || 'On-chain DBC pool data is unavailable.'));
      setRefreshedAt(new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not refresh Solana pool state.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 15_000);
    const visible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [refresh]);

  const allPools = useMemo(() => [
    ...(feed?.new ?? []),
    ...(feed?.graduating ?? []),
    ...(feed?.graduated ?? []),
  ], [feed]);

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return {
        fresh: feed?.new ?? [],
        graduating: feed?.graduating ?? [],
        graduated: feed?.graduated ?? [],
      };
    }
    const filterPool = (pool: Pool) =>
      pool.baseMint.toLowerCase().includes(term)
      || pool.creator.toLowerCase().includes(term)
      || pool.poolAddress.toLowerCase().includes(term)
      || pool.tokenSymbol?.toLowerCase().includes(term)
      || pool.tokenName?.toLowerCase().includes(term);

    return {
      fresh: (feed?.new ?? []).filter(filterPool),
      graduating: (feed?.graduating ?? []).filter(filterPool),
      graduated: (feed?.graduated ?? []).filter(filterPool),
    };
  }, [feed, query]);

  const directoryPools = useMemo(
    () => sortLaunchpadDirectory(filterLaunchpadDirectory(allPools, query, directoryFilter), directorySort),
    [allPools, query, directoryFilter, directorySort],
  );

  const leader = useMemo(() => {
    const candidates = allPools.filter((pool) =>
      !pool.migrated && pool.hasSwap && pool.spotPriceSol !== null,
    );
    return [...candidates].sort((a, b) => b.progressBps - a.progressBps)[0] ?? null;
  }, [allPools]);

  const configured = Boolean(feed?.configAddress || feed?.launchpadConfig?.address || feed?.tiers?.length);

  return (
    <main className={directory ? 'wl-launchpad wl-directory' : stages ? 'wl-launchpad wl-launch-stages' : 'wl-launchpad'}>
      {directory ? (
        <section className="wl-directory-intro">
          <div>
            <div className="wl-eyebrow"><i /> LIVE ON-CHAIN DIRECTORY</div>
            <h1>All launched coins</h1>
            <p>Coins are discovered from verified Blitz and Titan Meteora DBC configs, including matching creator-owned Blitz supply profiles. No sample listings or manually entered token cards are used. Every listing is labelled with its tier and network.</p>
          </div>
          <strong>{feed?.total ?? 0}<span> discovered pools</span></strong>
        </section>
      ) : null}
      {stages ? (
        <section className="wl-stage-intro">
          <div>
            <div className="wl-eyebrow"><i /> LIVE POOL LIFECYCLE</div>
            <h1>Every pool, <span>its next stage.</span></h1>
            <p>Follow verified Meteora DBC pools from first discovery through the graduation threshold and into DAMM v2.</p>
          </div>
          <Link href="/coins" className="wl-hero-secondary">Browse all coins <ArrowUpRight size={14} /></Link>
        </section>
      ) : null}
      {devnetCertifications.length && !stages ? (
        <section className="wl-devnet-certifications" aria-labelledby="wl-devnet-certifications-title">
          <header className="wl-devnet-certifications-heading">
            <div>
              <div className="wl-eyebrow"><i /> PUBLIC PRE-MAINNET TEST RECORD</div>
              <h2 id="wl-devnet-certifications-title">Verified Devnet launch tests</h2>
              <p>These records are written only after the complete on-chain lifecycle and software checks pass. They prove test-network execution; they are not Mainnet launches or evidence of Mainnet liquidity.</p>
            </div>
            <span className="wl-pool-network is-devnet">DEVNET · TEST ONLY</span>
          </header>
          <div className="wl-devnet-certification-list">
            {devnetCertifications.map((record) => (
              <article className="wl-devnet-certification" key={record.transactions.sell}>
                <div className="wl-devnet-certification-top">
                  <div>
                    <strong>{record.token.name}</strong>
                    <small>${record.token.symbol} · Stage 1 test token</small>
                  </div>
                  <span className="wl-devnet-pass">STAGE 1 PASSED</span>
                </div>
                <div className="wl-devnet-certification-details">
                  <span>Certified {new Date(record.certifiedAt).toLocaleString()}</span>
                  <code title={record.token.mint}>Mint: {shortAddress(record.token.mint)}</code>
                  <code title={record.poolAddress}>Blitz pool: {shortAddress(record.poolAddress)}</code>
                  {record.titanToken && record.titanPoolAddress ? (
                    <>
                      <code title={record.titanToken.mint}>Titan mint: {shortAddress(record.titanToken.mint)}</code>
                      <code title={record.titanPoolAddress}>Titan pool: {shortAddress(record.titanPoolAddress)}</code>
                    </>
                  ) : null}
                </div>
                <div className="wl-devnet-certification-actions">
                  <a href={'https://solscan.io/account/' + encodeURIComponent(record.token.mint) + '?cluster=devnet'} target="_blank" rel="noreferrer">View Devnet token</a>
                  <a href={'https://solscan.io/account/' + encodeURIComponent(record.poolAddress) + '?cluster=devnet'} target="_blank" rel="noreferrer">View DBC pool</a>
                  <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.createPoolAndFirstBuy) + '?cluster=devnet'} target="_blank" rel="noreferrer">Create + first buy</a>
                  <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.followUpBuy) + '?cluster=devnet'} target="_blank" rel="noreferrer">Follow-up buy</a>
                  <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.sell) + '?cluster=devnet'} target="_blank" rel="noreferrer">Sell</a>
                  <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.partnerFeeClaim) + '?cluster=devnet'} target="_blank" rel="noreferrer">Partner fee claim</a>
                  <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.creatorFeeClaim) + '?cluster=devnet'} target="_blank" rel="noreferrer">Creator fee claim</a>
                  {record.titanToken && record.titanPoolAddress ? (
                    <>
                      <a href={'https://solscan.io/account/' + encodeURIComponent(record.titanToken.mint) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan token</a>
                      <a href={'https://solscan.io/account/' + encodeURIComponent(record.titanPoolAddress) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan DBC pool</a>
                      {record.transactions.titanCreatePoolAndFirstBuy ? <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.titanCreatePoolAndFirstBuy) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan create + first buy</a> : null}
                      {record.transactions.titanFollowUpBuy ? <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.titanFollowUpBuy) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan buy</a> : null}
                      {record.transactions.titanSell ? <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.titanSell) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan sell</a> : null}
                      {record.transactions.titanPartnerFeeClaim ? <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.titanPartnerFeeClaim) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan partner claim</a> : null}
                      {record.transactions.titanCreatorFeeClaim ? <a href={'https://solscan.io/tx/' + encodeURIComponent(record.transactions.titanCreatorFeeClaim) + '?cluster=devnet'} target="_blank" rel="noreferrer">Titan creator claim</a> : null}
                    </>
                  ) : null}
                </div>
                <small className="wl-devnet-disclaimer">Devnet assets have no Mainnet status or assumed monetary value. DAMM v2 migration was build-checked only and was not submitted.</small>
              </article>
            ))}
          </div>
        </section>
      ) : null}
      {!directory && !stages ? (
      <section className="wl-launchpad-hero">
        <div className="wl-hero-copy">
          <div className="wl-eyebrow"><i /> SOLANA / METEORA DBC / ON-CHAIN POOLS</div>
          <h1>Launch on-chain.<br /><span>Trade the curve.</span></h1>
          <p>
            Live Meteora Dynamic Bonding Curve discovery. Token reserves, prices,
            fee accrual and migration state are read directly from Solana RPC.
          </p>
          <div className="wl-hero-actions">
            <Link href="/launch" className="wl-hero-primary">Prepare token metadata <ArrowUpRight size={15} /></Link>
            <Link href="/coins" className="wl-hero-secondary">Explore all coins <ArrowUpRight size={14} /></Link>
            <Link href="/pool-stages" className="wl-hero-secondary">Pool stages <ArrowUpRight size={14} /></Link>
            <Link href="/rewards" className="wl-hero-secondary">Creator &amp; partner fees <ArrowUpRight size={14} /></Link>
          </div>
        </div>
        <div className="wl-hero-stats">
          <div>
            <span>SOL / USD</span>
            <strong>{feed?.solUsd
              ? '$' + feed.solUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })
              : '—'}</strong>
            <small>Public DEX Screener SOL pairs</small>
          </div>
          <div><span>DBC POOLS</span><strong>{feed?.total ?? '—'}</strong><small>Verified across Blitz and Titan configs</small></div>
          <div>
            <span>INITIAL VIRTUAL FDV</span>
            <strong>{feed?.tiers?.length
              ? feed.tiers.map((tier) => (tier.tier === 'blitz' ? 'Blitz ' : 'Titan ') + tier.initialVirtualMarketCapSol + ' SOL').join(' · ')
              : 'Blitz 18 · Titan 28 SOL'}</strong>
            <small>{feed?.tiers?.length === 2 ? 'Initial FDV verified from both tier configs' : 'FDV target · checked per tier'}</small>
          </div>
          <div>
            <span>GRADUATION FDV</span>
            <strong>{feed?.tiers?.length
              ? feed.tiers.map((tier) => (tier.tier === 'blitz' ? 'Blitz ' : 'Titan ') + tier.graduationMarketCapSol + ' SOL').join(' · ')
              : 'Blitz 35 · Titan 85 SOL'}</strong>
            <small>{feed?.tiers?.length === 2 ? 'Graduation FDV verified from both tier configs' : 'FDV target · checked per tier'}</small>
          </div>
          <div>
            <span>MIGRATION THRESHOLD</span>
            <strong>{feed?.tiers?.length
              ? feed.tiers.map((tier) => (tier.tier === 'blitz' ? 'Blitz ' : 'Titan ') + tier.migrationQuoteThresholdSol + ' SOL').join(' · ')
              : 'Blitz 14.617 · Titan 30.996 SOL'}</strong>
            <small>Quote-reserve thresholds, not FDV targets</small>
          </div>
        </div>
      </section>
      ) : null}

      {!directory && !stages ? (
      <section className="wl-king-card">
        <div className="wl-king-label"><Activity size={14} /> LEADING ACTIVE CURVE <span>LIVE POOL DATA</span></div>
        {leader ? (
          <>
            <div className="wl-king-main">
              <div>
                <small>MOST ADVANCED ACTIVE CURVE WITH OBSERVED SWAPS</small>
                <h2>{leader.tokenName || shortAddress(leader.baseMint)}</h2>
                <p>{leader.tokenSymbol ? '$' + leader.tokenSymbol + ' · ' : ''}{shortAddress(leader.baseMint)}</p>
              </div>
              <div className="wl-king-progress">
                <strong>{leader.progressPercent}%</strong>
                <span>migration progress</span>
              </div>
            </div>
            <div className="wl-king-bottom">
              <span>Based on live quote reserve vs the PoolConfig threshold, not a return or price-momentum prediction.</span>
              <Link href={'/token/' + leader.baseMint}>View details <ArrowUpRight size={13} /></Link>
            </div>
          </>
        ) : (
          <div className="wl-king-empty">
            <Activity size={18} />
            <div>
              <strong>{configured ? 'No active curve with an observed swap yet' : 'Partner PoolConfig not initialized'}</strong>
              <span>{configured
                ? 'The leader card will appear once RPC shows a real DBC swap and usable pool price.'
                : 'Set the verified PoolConfig and fee-claimer public keys in src/config/launchpad.ts after initialization. No sample pools are shown.'}</span>
            </div>
          </div>
        )}
      </section>
      ) : null}

      <section className="wl-toolbar">
        <label>
          <Search size={16} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search by token name, ticker, token address, creator or pool"
            autoComplete="off"
            placeholder={directory ? 'Name, ticker, token address or creator' : 'Name, ticker, token address, creator or pool'}
          />
        </label>
      </section>

      {directory ? (
        <section className="wl-directory-controls" aria-label="Coin directory filters and sorting">
          <div className="wl-directory-tabs" role="group" aria-label="Filter coins">
            {([
              ['all', 'All coins'],
              ['live', 'Live bonding curve'],
              ['near-graduation', 'About to graduate'],
              ['graduated', 'Graduated (DAMM v2)'],
            ] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={directoryFilter === value}
                className={directoryFilter === value ? 'active' : ''}
                onClick={() => setDirectoryFilter(value)}>{label}</button>
            ))}
          </div>
          <label className="wl-directory-sort">
            <span>Sort</span>
            <select value={directorySort} onChange={(event) => setDirectorySort(event.target.value as LaunchpadDirectorySort)}>
              <option value="newest">Newest first</option>
              <option value="market-cap">Highest market cap (FDV)</option>
              <option value="graduation">Closest to graduation</option>
            </select>
          </label>
        </section>
      ) : null}

      {error ? <div className="wl-error" role="alert">{error}</div> : null}
      {feed?.state === 'not_configured' ? (
        <div className="wl-config-notice">
          <ShieldCheck size={18} />
          <div>
            <strong>Launchpad discovery is waiting for its partner PoolConfig</strong>
            <p>
              Live feeds are intentionally empty until the configured address is verified against the Meteora program owner,
              discriminator, quote mint, fixed supply and migration settings. This build does not invent a demo token or
              pretend the protocol has been initialized.
            </p>
          </div>
        </div>
      ) : null}

      {directory ? (
        <section className="wl-directory-results" aria-label="Launched coins">
          {directoryPools.length ? directoryPools.map((pool) => (
            <PoolCard key={pool.baseMint} pool={pool} />
          )) : (
            <div className="wl-empty-pools wl-directory-empty">
              <Activity size={20} />
              <strong>{loading ? 'Loading on-chain pools…' : 'No coins match this view'}</strong>
              <span>{feed?.state === 'not_configured'
                ? 'The directory will populate once a verified DBC PoolConfig is configured and RPC discovery is available.'
                : 'Try another search or filter. This directory does not insert demo coins.'}</span>
            </div>
          )}
        </section>
      ) : null}

      {stages ? (
      <section className="wl-pool-boards">
        <PoolColumn
          title="New creations"
          description="Active curves with less than 80% of the verified quote threshold."
          pools={matches.fresh}
         
          loading={loading}
          empty="New pools will appear here after the configured DBC account exists on-chain."
          tone="new"
        />
        <PoolColumn
          title="About to graduate"
          description="Live curves at 80% or more of the quote-reserve migration threshold."
          pools={matches.graduating}
         
          loading={loading}
          empty="No active curves are currently within the graduation band."
          tone="graduating"
        />
        <PoolColumn
          title="Graduated to DAMM v2"
          description="Pools whose on-chain DBC state reports migration complete."
          pools={matches.graduated}
         
          loading={loading}
          empty="No migrated pools under this config have been found."
          tone="graduated"
        />
      </section>
      ) : null}

      {feed?.truncated ? (
        <div className="wl-error">Pool discovery is capped at 250 accounts per response. Fee and pool totals may be partial.</div>
      ) : null}

      <section className="wl-release-strip" aria-label="Wallet and launch safety notes">
        <div className="wl-release-card wl-release-wallet"><span className="wl-release-icon"><ShieldCheck size={18} aria-hidden="true" /></span><span>Wallet control remains with you. No private key is sent to WELP.</span></div>
        <div className="wl-release-card wl-release-countdown"><span className="wl-release-icon"><Clock3 size={18} aria-hidden="true" /></span><span>Anti-sniper countdowns use the verified PoolConfig activation mode and current Solana slot. Slot count is authoritative; seconds are estimates.</span></div>
        <div className="wl-release-card wl-release-quickbuy"><span className="wl-release-icon"><Wallet size={18} aria-hidden="true" /></span><span>Quick-buy sizes are wallet handoff preferences only. DBC transaction signing remains disabled pending the SDK security audit and Devnet lifecycle gate.</span></div>
      </section>

      <footer className="wl-footer">
        <span>{feed?.total ?? 0} verified pools · updated {refreshedAt || '—'} · {feed?.truncated ? 'display capped at 250 pools' : 'direct RPC state'}</span>
        <button type="button" onClick={() => void refresh()} disabled={loading}>
          <RefreshCw size={13} className={loading ? 'wl-spin' : ''} /> Refresh
        </button>
      </footer>
    </main>
  );
}
