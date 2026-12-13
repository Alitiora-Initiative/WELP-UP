'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { Activity, ArrowDownRight, ArrowUpRight, Check, ChevronRight, CircleDashed, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { client } from '@/components/Providers';
import type { MeteoraWallet, MeteoraWalletAccount } from '@/lib/meteora-wallet';
import { getMeteoraWalletCapability } from '@/lib/meteora-wallet';
import './meteora-dbc.css';

const WALLET_CHAIN = 'solana:mainnet';
const SDK_TRANSACTION_BUILDER_READY = false;

type Config = {
  quoteMint: string;
  feeClaimer: string;
  migrationOption: number;
  tokenDecimals: number;
  fixedTokenSupplyFlag: number;
  creatorTradingFeePercentage: number;
  migrationQuoteThresholdRaw: string;
};

type Status = {
  ok: boolean;
  state?: string;
  error?: string;
  address?: string;
  migrationQuoteThreshold?: string;
  config?: Config;
  updatedAt: string;
  blockers: string[];
};

type Pool = {
  poolAddress: string;
  creator: string;
  baseMint: string;
  baseReserveTokens: string;
  quoteReserveSol: string;
  progressBps: number;
  progressPercent: string;
  migrated: boolean;
  poolKind: 'virtual' | 'transfer-hook';
};

type Pools = {
  total?: number;
  truncated?: boolean;
  error?: string;
  active?: Pool[];
  nearGraduation?: Pool[];
  graduated?: Pool[];
};

type Draft = { name: string; symbol: string; uri: string; firstBuySol: string };

function shortAddress(value: string) {
  return value.length > 15 ? `${value.slice(0, 7)}…${value.slice(-6)}` : value;
}

function explorer(kind: 'account' | 'token', value: string) {
  return `https://solscan.io/${kind}/${encodeURIComponent(value)}`;
}

function isMetadataUri(value: string) {
  return value.startsWith('ipfs://') || value.startsWith('https://');
}

function PoolCard({ pool }: { pool: Pool }) {
  return (
    <article className="dbc-pool-card">
      <header className="dbc-pool-card-head">
        <div className={pool.migrated ? 'dbc-token-avatar dbc-token-avatar--gold' : 'dbc-token-avatar'}>{pool.migrated ? 'D' : 'M'}</div>
        <div className="dbc-token-id">
          <strong>{shortAddress(pool.baseMint)}</strong>
          <small>Creator {shortAddress(pool.creator)}</small>
        </div>
        <span className={pool.migrated ? 'dbc-state dbc-state--migrated' : 'dbc-state'}>{pool.migrated ? 'DAMM v2' : pool.poolKind === 'transfer-hook' ? 'DBC hook' : 'DBC curve'}</span>
      </header>
      {!pool.migrated && (
        <div className="dbc-progress">
          <div><span>Curve progress</span><b>{pool.progressPercent}%</b></div>
          <div className="dbc-progress-rail"><span style={{ width: `${Math.min(100, pool.progressBps / 100)}%` }} /></div>
        </div>
      )}
      <div className="dbc-metrics">
        <div><small>QUOTE RESERVE</small><b>{pool.quoteReserveSol} SOL</b></div>
        <div><small>BASE RESERVE</small><b>{pool.baseReserveTokens}</b></div>
      </div>
      <footer>
        <a href={explorer('account', pool.poolAddress)} target="_blank" rel="noreferrer">Pool account <ExternalLink size={12} /></a>
        <a href={explorer('token', pool.baseMint)} target="_blank" rel="noreferrer">Mint <ArrowUpRight size={12} /></a>
      </footer>
    </article>
  );
}

function PoolColumn({ title, hint, pools, tone }: { title: string; hint: string; pools: Pool[]; tone: 'orange' | 'gold' | 'neutral' }) {
  return (
    <section className="dbc-column">
      <div className="dbc-column-head">
        <div><h3>{title}</h3><p>{hint}</p></div>
        <span className={`dbc-column-count dbc-column-count--${tone}`}>{pools.length}</span>
      </div>
      {pools.length
        ? <div className="dbc-card-list">{pools.map(pool => <PoolCard key={pool.poolAddress} pool={pool} />)}</div>
        : <div className="dbc-empty"><CircleDashed size={19} /><strong>Nothing to show yet</strong><p>No verified DBC pools match this section for the configured partner account.</p></div>}
    </section>
  );
}

function ReadinessItem({ label, detail, state }: { label: string; detail: string; state: 'ready' | 'blocked' | 'waiting' }) {
  const Icon = state === 'ready' ? Check : state === 'blocked' ? LockKeyhole : CircleDashed;
  const statusLabel = state === 'ready' ? 'READY' : state === 'blocked' ? 'LOCKED' : 'WAITING';
  return (
    <div className={`dbc-readiness-item dbc-readiness-item--${state}`}>
      <span className="dbc-readiness-icon"><Icon size={14} /></span>
      <div><b>{label}</b><small>{detail}</small></div>
      <em>{statusLabel}</em>
    </div>
  );
}

export function MeteoraDcbLaunchpad() {
  const connected = useConnectedWallet(client);
  const [status, setStatus] = useState<Status | null>(null);
  const [pools, setPools] = useState<Pools | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshError, setRefreshError] = useState('');
  const [activeBoard, setActiveBoard] = useState<'active' | 'graduating' | 'migrated'>('active');
  const [review, setReview] = useState(false);
  const [draft, setDraft] = useState<Draft>({ name: '', symbol: '', uri: '', firstBuySol: '0' });
  const [formError, setFormError] = useState('');
  const [reviewDraft, setReviewDraft] = useState<Draft | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [statusResponse, poolsResponse] = await Promise.all([
        fetch('/api/meteora-dbc/status', { cache: 'no-store' }),
        fetch('/api/meteora-dbc/pools', { cache: 'no-store' }),
      ]);
      const [statusData, poolsData] = await Promise.all([statusResponse.json(), poolsResponse.json()]);
      setStatus(statusData as Status);
      setPools(poolsData as Pools);
      setRefreshError('');
    } catch (caught) {
      setRefreshError(caught instanceof Error ? caught.message : 'Meteora account data could not be refreshed.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => { void refresh(); }, 0);
    const timer = window.setInterval(() => { void refresh(); }, 20_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [refresh]);

  const walletCapability = connected
    ? getMeteoraWalletCapability(
      connected.wallet as unknown as MeteoraWallet,
      connected.account as unknown as MeteoraWalletAccount,
      WALLET_CHAIN,
    )
    : getMeteoraWalletCapability(null, null, WALLET_CHAIN);

  const config = status?.ok ? status.config : undefined;
  const activePools = pools?.active ?? [];
  const graduatingPools = pools?.nearGraduation ?? [];
  const migratedPools = pools?.graduated ?? [];
  const visiblePools = activeBoard === 'active' ? activePools : activeBoard === 'graduating' ? graduatingPools : migratedPools;

  function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draft.name.trim();
    const symbol = draft.symbol.trim().toUpperCase();
    const uri = draft.uri.trim();
    const firstBuy = Number(draft.firstBuySol);

    if (name.length < 2 || name.length > 32) {
      setFormError('Token name must contain 2–32 characters.');
      return;
    }
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) {
      setFormError('Ticker must contain 2–10 letters or numbers.');
      return;
    }
    if (!isMetadataUri(uri)) {
      setFormError('Metadata URI must use https:// or ipfs://.');
      return;
    }
    if (!Number.isFinite(firstBuy) || firstBuy < 0 || firstBuy > 100) {
      setFormError('First-buy planning amount must be between 0 and 100 SOL.');
      return;
    }

    setFormError('');
    setReviewDraft({ name, symbol, uri, firstBuySol: firstBuy.toString() });
    setReview(true);
  }

  function editDraft() {
    setReview(false);
    setFormError('');
  }

  return (
    <section className="dbc-console" aria-labelledby="dbc-heading">
      <div className="dbc-topline">
        <div className="dbc-brand-lockup">
          <span className="dbc-brand-mark">W</span>
          <div><b>WELP UP</b><small>LAUNCH STUDIO / DBC</small></div>
        </div>
        <div className="dbc-topline-actions">
          <span className="dbc-network-chip"><i /> SOLANA MAINNET</span>
          <button className="dbc-refresh" type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} /> {loading ? 'Syncing' : 'Refresh data'}</button>
        </div>
      </div>

      <div className="dbc-hero">
        <div className="dbc-hero-copy">
          <span className="dbc-eyebrow"><i /> METEORA DYNAMIC BONDING CURVE</span>
          <h2 id="dbc-heading">Launch with clarity.<br /><span>Grow with conviction.</span></h2>
          <p>Configure a creator launch, review the on-chain partner settings, and follow real bonding curves through graduation to DAMM v2.</p>
          <div className="dbc-hero-tags">
            <span><ShieldCheck size={13} /> Non-custodial wallet flow</span>
            <span><Activity size={13} /> Direct on-chain discovery</span>
          </div>
        </div>
        <div className="dbc-hero-stamp">
          <div className="dbc-stamp-orbit"><span>DBC</span><i /><i /><i /></div>
          <b>FROM CURVE<br />TO MARKET</b>
          <small>WELP UP / SOLANA</small>
        </div>
      </div>

      <div className="dbc-summary-grid">
        <div className="dbc-summary-card">
          <small>PARTNER CONFIG</small>
          <strong>{status?.ok ? 'Verified' : loading ? 'Checking' : 'Not connected'}</strong>
          <span>{status?.address ? shortAddress(status.address) : 'Awaiting public config address'}</span>
        </div>
        <div className="dbc-summary-card">
          <small>QUOTE ASSET</small>
          <strong>{config?.quoteMint === 'So11111111111111111111111111111111111111112' ? 'Wrapped SOL' : config ? shortAddress(config.quoteMint) : '—'}</strong>
          <span>{status?.migrationQuoteThreshold ? `Graduation at ${status.migrationQuoteThreshold} SOL` : 'Quote mint not verified'}</span>
        </div>
        <div className="dbc-summary-card">
          <small>POOL DISCOVERY</small>
          <strong>{typeof pools?.total === 'number' ? pools.total.toLocaleString() : '—'}</strong>
          <span>Matching accounts from Solana RPC</span>
        </div>
        <div className="dbc-summary-card dbc-summary-card--accent">
          <small>TRANSACTION MODE</small>
          <strong>Review first</strong>
          <span>Wallet signing remains gated</span>
        </div>
      </div>

      <div className="dbc-main-grid" id="dbc-launch-workspace">
        <section className="dbc-workspace-card">
          <div className="dbc-section-heading">
            <div><span className="dbc-section-kicker">01 / CREATOR WORKSPACE</span><h3>{review ? 'Review your launch' : 'Shape your token'}</h3><p>Prepare the creator details that will be supplied to the DBC pool metadata transaction.</p></div>
            <span className="dbc-lock-chip"><LockKeyhole size={12} /> PREPARE ONLY</span>
          </div>

          <div className="dbc-stepper">
            <div className={review ? 'dbc-step' : 'dbc-step is-active'}><span>1</span><b>Details</b></div>
            <div className="dbc-step-line" />
            <div className={review ? 'dbc-step is-active' : 'dbc-step'}><span>2</span><b>Review</b></div>
            <div className="dbc-step-line" />
            <div className="dbc-step is-locked"><span>3</span><b>Sign</b></div>
          </div>

          {!review ? (
            <form className="dbc-launch-form" onSubmit={handleReview}>
              <div className="dbc-form-grid">
                <label className="dbc-field"><span>Token name</span><input autoComplete="off" maxLength={32} placeholder="e.g. WELP Protocol" value={draft.name} onChange={event => setDraft(value => ({ ...value, name: event.target.value }))} /><small>2–32 characters</small></label>
                <label className="dbc-field"><span>Ticker</span><input autoComplete="off" maxLength={10} placeholder="e.g. WELP" value={draft.symbol} onChange={event => setDraft(value => ({ ...value, symbol: event.target.value.toUpperCase() }))} /><small>2–10 letters or numbers</small></label>
                <label className="dbc-field dbc-field--wide"><span>Metadata URI</span><input autoComplete="off" placeholder="https://… or ipfs://…" value={draft.uri} onChange={event => setDraft(value => ({ ...value, uri: event.target.value }))} /><small>Upload your token metadata to IPFS or a permanent HTTPS host before launching.</small></label>
                <label className="dbc-field"><span>Optional first-buy plan <em>SOL</em></span><input inputMode="decimal" min="0" max="100" step="0.001" type="number" value={draft.firstBuySol} onChange={event => setDraft(value => ({ ...value, firstBuySol: event.target.value }))} /><small>Planning value only. No funds are reserved.</small></label>
                <div className="dbc-field dbc-field--policy"><span>Launch policy</span><div><b>{config?.fixedTokenSupplyFlag === 1 ? 'Fixed supply' : 'Config pending'}</b><small>{config ? `${config.tokenDecimals} decimals · partner-configured` : 'Supply and decimals will be shown after config verification.'}</small></div></div>
              </div>
              {formError && <p className="dbc-form-error" role="alert">{formError}</p>}
              <div className="dbc-form-foot">
                <p>Reviewing details does not upload metadata, reserve tokens, or create a transaction.</p>
                <button className="dbc-primary-action" type="submit">Review launch <ChevronRight size={16} /></button>
              </div>
            </form>
          ) : (
            <div className="dbc-review-panel">
              <div className="dbc-review-token">
                <div className="dbc-review-token-mark">{reviewDraft?.symbol.slice(0, 1) ?? 'W'}</div>
                <div><small>YOUR TOKEN</small><strong>{reviewDraft?.name}</strong><span>${reviewDraft?.symbol}</span></div>
                <span className="dbc-review-state">DRAFT</span>
              </div>
              <div className="dbc-review-grid">
                <div><small>METADATA URI</small><b>{reviewDraft?.uri}</b></div>
                <div><small>FIRST-BUY PLAN</small><b>{reviewDraft?.firstBuySol} SOL</b></div>
                <div><small>QUOTE ASSET</small><b>{config ? 'WSOL' : 'Unverified'}</b></div>
                <div><small>GRADUATION</small><b>{status?.migrationQuoteThreshold ? `${status.migrationQuoteThreshold} SOL` : 'Config pending'}</b></div>
              </div>
              <div className="dbc-review-warning"><LockKeyhole size={15} /><p>This draft is ready for a protocol review, not for signing. WELP has not yet certified the SDK pool-creation transaction or simulated a complete launch on Devnet.</p></div>
              <div className="dbc-form-foot">
                <button className="dbc-secondary-action" type="button" onClick={editDraft}><ArrowDownRight size={15} /> Edit details</button>
                <button className="dbc-primary-action" type="button" disabled title="Meteora SDK pool-creation builder and Devnet simulation are not yet certified">Transaction locked <LockKeyhole size={14} /></button>
              </div>
            </div>
          )}
        </section>

        <aside className="dbc-side-stack">
          <section className="dbc-side-card dbc-config-card">
            <div className="dbc-section-heading dbc-section-heading--compact"><div><span className="dbc-section-kicker">02 / ON-CHAIN SETTINGS</span><h3>Partner configuration</h3></div><span className={status?.ok ? 'dbc-config-state is-verified' : 'dbc-config-state'}>{status?.ok ? 'VERIFIED' : 'PENDING'}</span></div>
            <div className="dbc-config-grid">
              <div><small>CONFIG ADDRESS</small><b>{status?.address ? shortAddress(status.address) : 'Not configured'}</b></div>
              <div><small>FEE CLAIMER</small><b>{config?.feeClaimer ? shortAddress(config.feeClaimer) : '—'}</b></div>
              <div><small>MIGRATION TARGET</small><b>{config?.migrationOption === 1 ? 'DAMM v2' : 'Unverified'}</b></div>
              <div><small>TOKEN STANDARD</small><b>{config?.fixedTokenSupplyFlag === 1 ? 'Fixed-supply flag' : 'Unverified'}</b></div>
              <div><small>DECIMALS</small><b>{config ? config.tokenDecimals : '—'}</b></div>
              <div><small>CREATOR FEE FIELD</small><b>{config ? `${config.creatorTradingFeePercentage}%` : '—'}</b></div>
            </div>
            <p className="dbc-config-footnote">Fee percentage is displayed as stored in the PoolConfig; it is not a net execution-fee quote.</p>
            {status?.error && <p className="dbc-inline-alert">{status.error}</p>}
          </section>

          <section className="dbc-side-card dbc-wallet-card">
            <div className="dbc-section-heading dbc-section-heading--compact"><div><span className="dbc-section-kicker">03 / SIGNING BRIDGE</span><h3>Wallet readiness</h3></div><Wallet size={18} /></div>
            <div className="dbc-wallet-identity">
              <span className="dbc-wallet-avatar"><Wallet size={17} /></span>
              <div><b>{connected ? connected.wallet.name : 'No wallet connected'}</b><small>{connected ? shortAddress(connected.account.address) : 'Connect using the site navigation'}</small></div>
            </div>
            <div className="dbc-readiness-list">
              <ReadinessItem label="Connected wallet" detail={connected ? 'Wallet account detected in Solana Kit.' : 'Wallet connection is required.'} state={connected ? 'ready' : 'waiting'} />
              <ReadinessItem label="Wallet Standard signing" detail={walletCapability.reason} state={walletCapability.supported ? 'ready' : 'waiting'} />
              <ReadinessItem label="Meteora SDK builder" detail="Pool creation, mint signer and first-buy transaction composition are not yet certified." state="blocked" />
              <ReadinessItem label="Devnet lifecycle test" detail="Create, buy, sell and account-state checks must pass before mainnet signing." state="blocked" />
            </div>
            <p className="dbc-wallet-note">The wallet bridge sends only the exact serialized transaction supplied by the reviewed SDK builder. No private key is stored by WELP.</p>
          </section>
        </aside>
      </div>

      <div className="dbc-pools-section">
        <div className="dbc-section-heading dbc-pools-heading"><div><span className="dbc-section-kicker">04 / LIVE MARKET INTELLIGENCE</span><h3>Follow the curve.</h3><p>Pool reserves and graduation state are read from the configured DBC accounts. No sample markets or estimated activity.</p></div><span className="dbc-live-chip"><i /> ON-CHAIN DATA</span></div>
        <div className="dbc-pool-tabs" role="tablist" aria-label="Meteora pool categories">
          <button type="button" role="tab" aria-selected={activeBoard === 'active'} className={activeBoard === 'active' ? 'is-active' : ''} onClick={() => setActiveBoard('active')}>Active curves <b>{activePools.length}</b></button>
          <button type="button" role="tab" aria-selected={activeBoard === 'graduating'} className={activeBoard === 'graduating' ? 'is-active' : ''} onClick={() => setActiveBoard('graduating')}>Near graduation <b>{graduatingPools.length}</b></button>
          <button type="button" role="tab" aria-selected={activeBoard === 'migrated'} className={activeBoard === 'migrated' ? 'is-active' : ''} onClick={() => setActiveBoard('migrated')}>Migrated <b>{migratedPools.length}</b></button>
        </div>
        {refreshError && <p className="dbc-inline-alert">{refreshError}</p>}
        {pools?.error && status?.ok && <p className="dbc-inline-alert">{pools.error}</p>}
        <div className="dbc-board">
          {visiblePools.length ? visiblePools.map(pool => <PoolCard key={pool.poolAddress} pool={pool} />) : (
            <div className="dbc-board-empty"><CircleDashed size={22} /><b>{loading ? 'Reading DBC accounts…' : 'No indexed pools in this view'}</b><span>{status?.ok ? 'The configured partner account currently has no matching pool records in this category.' : 'Set a valid partner PoolConfig address to start reading its launch pools.'}</span></div>
          )}
        </div>
        <div className="dbc-footer"><span>{typeof pools?.total === 'number' ? `${pools.total} matching on-chain account(s)` : loading ? 'Synchronizing account data' : 'Pool count unavailable'}</span><span>{pools?.truncated ? 'Showing the first 250 accounts' : `Last checked ${status?.updatedAt ? new Date(status.updatedAt).toLocaleTimeString() : '—'}`}</span></div>
      </div>

      {!!status?.blockers?.length && <details className="dbc-gates">
        <summary><LockKeyhole size={14} /> Open remaining release gates</summary>
        <ul>{status.blockers.map(item => <li key={item}>{item}</li>)}</ul>
      </details>}
      <p className="dbc-disclaimer">A pool's migrated flag is not proof of locked liquidity or a security audit. Verify DAMM v2 position and lock accounts independently before relying on graduation state.</p>
    </section>
  );
}
