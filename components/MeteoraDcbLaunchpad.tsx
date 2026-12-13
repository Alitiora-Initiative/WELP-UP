'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { clusterApiUrl, Connection } from '@solana/web3.js';
import Image from 'next/image';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { Activity, ArrowDownRight, ArrowUpRight, Check, ChevronRight, CircleDashed, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import { client } from '@/components/Providers';
import type { MeteoraWallet, MeteoraWalletAccount } from '@/lib/meteora-wallet';
import { getMeteoraWalletCapability } from '@/lib/meteora-wallet';
import {
  buildMeteoraLaunchTransaction,
  executeMeteoraLaunch,
  formatLamports,
  parseSolToLamports,
  validateMeteoraSlippageBps,
  type PreparedMeteoraLaunch,
} from '@/lib/meteora-dbc-transactions';
import './meteora-dbc.css';

const SOLANA_CLUSTER = process.env.NEXT_PUBLIC_SOLANA_CLUSTER === 'devnet' ? 'devnet' : 'mainnet-beta';
const WALLET_CHAIN = SOLANA_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';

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
  launchEnabled?: boolean;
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

type Draft = {
  name: string;
  symbol: string;
  description: string;
  website: string;
  twitter: string;
  telegram: string;
  firstBuySol: string;
};
type LaunchResult = { signature: string; mint: string; pool: string };

function shortAddress(value: string) {
  return value.length > 15 ? `${value.slice(0, 7)}…${value.slice(-6)}` : value;
}

function explorer(kind: 'account' | 'token', value: string) {
  return `https://solscan.io/${kind}/${encodeURIComponent(value)}`;
}

function formatRawTokenAmount(raw: string, decimals: number) {
  const amount = BigInt(raw);
  const scale = 10n ** BigInt(decimals);
  const whole = (amount / scale).toString();
  const fraction = (amount % scale).toString().padStart(decimals, '0').slice(0, 6).replace(/0+$/, '');
  return fraction ? whole + '.' + fraction : whole;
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
  const connection = useMemo(() => new Connection(
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL?.trim() || clusterApiUrl(SOLANA_CLUSTER),
    'confirmed',
  ), []);
  const [status, setStatus] = useState<Status | null>(null);
  const [pools, setPools] = useState<Pools | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshError, setRefreshError] = useState('');
  const [activeBoard, setActiveBoard] = useState<'active' | 'graduating' | 'migrated'>('active');
  const [review, setReview] = useState(false);
  const [draft, setDraft] = useState<Draft>({ name: '', symbol: '', description: '', website: '', twitter: '', telegram: '', firstBuySol: '0' });
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [slippageBps, setSlippageBps] = useState(100);
  const [preparing, setPreparing] = useState(false);
  const [signing, setSigning] = useState(false);
  const [prepared, setPrepared] = useState<PreparedMeteoraLaunch | null>(null);
  const [formError, setFormError] = useState('');
  const [reviewDraft, setReviewDraft] = useState<(Draft & { uri: string }) | null>(null);
  const [txResult, setTxResult] = useState<LaunchResult | null>(null);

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

  useEffect(() => () => {
    if (logoPreview) URL.revokeObjectURL(logoPreview);
    prepared?.baseMint.secretKey.fill(0);
  }, [logoPreview, prepared]);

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

  async function handleReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draft.name.trim();
    const symbol = draft.symbol.trim().toUpperCase();
    const description = draft.description.trim();
    const firstBuySol = draft.firstBuySol.trim() || '0';

    if (!connected) {
      setFormError('Connect a Solana wallet before preparing a launch.');
      return;
    }
    if (!walletCapability.supported) {
      setFormError(walletCapability.reason);
      return;
    }
    if (!status?.ok || !status.address) {
      setFormError('A verified Meteora DBC PoolConfig on the selected network is required.');
      return;
    }
    if (!logoFile) {
      setFormError('Upload a PNG, JPEG or WebP token logo before preparing the launch.');
      return;
    }
    if (name.length < 2 || name.length > 32) {
      setFormError('Token name must contain 2–32 characters.');
      return;
    }
    if (!/^[A-Z0-9]{2,10}$/.test(symbol)) {
      setFormError('Ticker must contain 2–10 letters or numbers.');
      return;
    }
    if (!description || description.length > 500) {
      setFormError('Token description must contain 1–500 characters.');
      return;
    }
    if (logoFile.size <= 0 || logoFile.size > 5 * 1024 * 1024) {
      setFormError('Token logo must be between 1 byte and 5 MB.');
      return;
    }
    try {
      parseSolToLamports(firstBuySol, true);
      validateMeteoraSlippageBps(slippageBps);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The launch amounts are invalid.');
      return;
    }

    setFormError('');
    setPreparing(true);
    setTxResult(null);
    try {
      const metadataForm = new FormData();
      metadataForm.set('name', name);
      metadataForm.set('symbol', symbol);
      metadataForm.set('description', description);
      metadataForm.set('website', draft.website.trim());
      metadataForm.set('twitter', draft.twitter.trim());
      metadataForm.set('telegram', draft.telegram.trim());
      metadataForm.set('image', logoFile);
      const metadataResponse = await fetch('/api/meteora-dbc/metadata', {
        method: 'POST',
        body: metadataForm,
        cache: 'no-store',
      });
      const metadataBody = await metadataResponse.json() as { metadataUri?: string; error?: string };
      if (!metadataResponse.ok || !metadataBody.metadataUri) {
        throw new Error(metadataBody.error || 'The token logo and metadata could not be pinned to IPFS.');
      }

      const built = await buildMeteoraLaunchTransaction({
        connection,
        configAddress: status.address,
        payerAddress: connected.account.address,
        name,
        symbol,
        metadataUri: metadataBody.metadataUri,
        firstBuySol,
        slippageBps,
      });
      setPrepared(built);
      setReviewDraft({
        ...draft,
        name,
        symbol,
        description,
        firstBuySol,
        uri: metadataBody.metadataUri,
      });
      setReview(true);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'The Meteora launch transaction could not be prepared.');
    } finally {
      setPreparing(false);
    }
  }

  async function handleSignLaunch() {
    if (!prepared || !connected || !walletCapability.supported) return;
    if (!status?.launchEnabled) {
      setFormError('Wallet signing remains locked until the full Devnet launch-to-graduation release gate is certified.');
      return;
    }
    setFormError('');
    setSigning(true);
    try {
      const result = await executeMeteoraLaunch({
        connection,
        prepared,
        wallet: connected.wallet as unknown as MeteoraWallet,
        account: connected.account as unknown as MeteoraWalletAccount,
        chain: WALLET_CHAIN,
      });
      setTxResult(result);
      setPrepared(null);
      setReview(false);
      setDraft({ name: '', symbol: '', description: '', website: '', twitter: '', telegram: '', firstBuySol: '0' });
      setLogoFile(null);
      setLogoPreview('');
      await refresh();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Wallet signing or on-chain launch confirmation failed.');
      setPrepared(null);
      setReview(false);
    } finally {
      prepared.baseMint.secretKey.fill(0);
      setSigning(false);
    }
  }

  function editDraft() {
    prepared?.baseMint.secretKey.fill(0);
    setPrepared(null);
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
          <span className="dbc-network-chip"><i /> {SOLANA_CLUSTER === 'devnet' ? 'SOLANA DEVNET' : 'SOLANA MAINNET'}</span>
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
          <strong>{prepared ? 'Simulated' : 'Prepare first'}</strong>
          <span>{status?.launchEnabled ? 'Wallet signing certified' : 'Signing waits for Devnet certification'}</span>
        </div>
      </div>

      <div className="dbc-main-grid" id="dbc-launch-workspace">
        <section className="dbc-workspace-card">
          <div className="dbc-section-heading">
            <div><span className="dbc-section-kicker">01 / CREATOR WORKSPACE</span><h3>{review ? 'Review your launch' : 'Shape your token'}</h3><p>Prepare the creator details that will be supplied to the DBC pool metadata transaction.</p></div>
            <span className="dbc-lock-chip"><ShieldCheck size={12} /> SIMULATE BEFORE SIGNING</span>
          </div>

          <div className="dbc-stepper">
            <div className={review ? 'dbc-step' : 'dbc-step is-active'}><span>1</span><b>Details</b></div>
            <div className="dbc-step-line" />
            <div className={review ? 'dbc-step is-active' : 'dbc-step'}><span>2</span><b>Review</b></div>
            <div className="dbc-step-line" />
            <div className={status?.launchEnabled ? 'dbc-step' : 'dbc-step is-locked'}><span>3</span><b>Sign</b></div>
          </div>

          {!review ? (
            <form className="dbc-launch-form" onSubmit={handleReview}>
              <div className="dbc-form-grid">
                <label className="dbc-field"><span>Token name</span><input autoComplete="off" maxLength={32} placeholder="e.g. WELP Protocol" value={draft.name} onChange={event => setDraft(value => ({ ...value, name: event.target.value }))} /><small>2–32 characters</small></label>
                <label className="dbc-field"><span>Ticker</span><input autoComplete="off" maxLength={10} placeholder="e.g. WELP" value={draft.symbol} onChange={event => setDraft(value => ({ ...value, symbol: event.target.value.toUpperCase() }))} /><small>2–10 letters or numbers</small></label>
                <label className="dbc-field dbc-field--wide"><span>Token description</span><textarea maxLength={500} rows={3} placeholder="Tell holders what this token represents." value={draft.description} onChange={event => setDraft(value => ({ ...value, description: event.target.value }))} /><small>1–500 characters, stored in the pinned metadata JSON.</small></label>
                <label className="dbc-field dbc-field--wide"><span>Token logo <em>PNG / JPEG / WEBP</em></span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
                  const file = event.target.files?.[0] ?? null;
                  if (logoPreview) URL.revokeObjectURL(logoPreview);
                  setLogoFile(file);
                  setLogoPreview(file ? URL.createObjectURL(file) : '');
                }} /><small>Required · maximum 5 MB. The image and metadata are pinned to IPFS.</small>{logoPreview && <span className="dbc-logo-preview"><Image src={logoPreview} alt="Token logo preview" width={54} height={54} unoptimized /><b>{logoFile?.name}</b></span>}</label>
                <label className="dbc-field"><span>Website <em>OPTIONAL</em></span><input autoComplete="url" type="url" placeholder="https://…" value={draft.website} onChange={event => setDraft(value => ({ ...value, website: event.target.value }))} /></label>
                <label className="dbc-field"><span>X / Twitter <em>OPTIONAL</em></span><input autoComplete="url" type="url" placeholder="https://x.com/…" value={draft.twitter} onChange={event => setDraft(value => ({ ...value, twitter: event.target.value }))} /></label>
                <label className="dbc-field dbc-field--wide"><span>Telegram <em>OPTIONAL</em></span><input autoComplete="url" type="url" placeholder="https://t.me/…" value={draft.telegram} onChange={event => setDraft(value => ({ ...value, telegram: event.target.value }))} /></label>
                <label className="dbc-field"><span>Initial buy <em>SOL · OPTIONAL</em></span><input autoComplete="off" inputMode="decimal" type="text" placeholder="0 to skip" value={draft.firstBuySol} onChange={event => setDraft(value => ({ ...value, firstBuySol: event.target.value }))} /><small>No WELP per-buy ceiling. Your balance, the DBC curve quote and Solana u64 bounds still apply.</small></label>
                <label className="dbc-field"><span>Slippage tolerance</span><select value={slippageBps.toString()} onChange={event => setSlippageBps(Number(event.target.value))}><option value="50">0.5%</option><option value="100">1%</option><option value="200">2%</option><option value="500">5%</option><option value="1000">10%</option><option value="2500">25%</option></select><small>Applied to the first-buy minimum output.</small></label>
                <div className="dbc-field dbc-field--policy"><span>Launch policy</span><div><b>{config?.fixedTokenSupplyFlag === 1 ? 'Fixed supply' : 'Config pending'}</b><small>{config ? config.tokenDecimals + ' decimals · partner-configured' : 'Supply and decimals will be shown after config verification.'}</small></div></div>
              </div>
              {formError && <p className="dbc-form-error" role="alert">{formError}</p>}
              <div className="dbc-form-foot">
                <p>WELP pins the uploaded logo and metadata, builds the SDK transaction and simulates it before wallet approval.</p>
                <button className="dbc-primary-action" type="submit" disabled={preparing || !walletCapability.supported || !status?.ok}>{preparing ? 'Uploading & simulating…' : 'Upload & simulate'} <ChevronRight size={16} /></button>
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
                <div><small>PINNED METADATA URI</small><b>{reviewDraft?.uri}</b></div>
                <div><small>ATOMIC FIRST BUY</small><b>{reviewDraft?.firstBuySol} SOL</b></div>
                <div><small>POOL CREATION FEE</small><b>{prepared ? formatLamports(BigInt(prepared.poolCreationFeeLamports)) + ' SOL' : '—'}</b></div>
                <div><small>MINIMUM TOKEN OUTPUT</small><b>{prepared ? formatRawTokenAmount(prepared.expectedTokenAmountRaw, prepared.tokenDecimals) : '—'} {reviewDraft?.symbol}</b></div>
                <div><small>QUOTE ASSET</small><b>{config ? 'WSOL' : 'Unverified'}</b></div>
                <div><small>GRADUATION</small><b>{status?.migrationQuoteThreshold ? status.migrationQuoteThreshold + ' SOL' : 'Config pending'}</b></div>
              </div>
              <div className="dbc-review-warning"><ShieldCheck size={15} /><p>Pre-sign simulation passed on {SOLANA_CLUSTER}. The exact SDK transaction is ready for review. Wallet signing remains disabled until Devnet create, buy, sell, fee-claim and DAMM v2 graduation tests are independently certified.</p></div>
              {formError && <p className="dbc-form-error" role="alert">{formError}</p>}
              <div className="dbc-form-foot">
                <button className="dbc-secondary-action" type="button" onClick={editDraft} disabled={signing}><ArrowDownRight size={15} /> Edit details</button>
                <button className="dbc-primary-action" type="button" onClick={() => void handleSignLaunch()} disabled={!prepared || !status?.launchEnabled || !walletCapability.supported || signing}>
                  {signing ? 'Confirming on Solana…' : status?.launchEnabled ? 'Sign & launch' : 'Signing locked pending Devnet'} <LockKeyhole size={14} />
                </button>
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
              <ReadinessItem label="Meteora SDK builder" detail={prepared ? 'Pool creation and optional atomic first-buy transaction built and simulated.' : 'SDK v2.0.1 create-pool and first-buy builders are integrated; prepare a transaction to simulate.'} state={prepared ? 'ready' : 'waiting'} />
              <ReadinessItem label="Devnet lifecycle test" detail="Create, buy, sell and account-state checks must pass before mainnet signing." state="blocked" />
            </div>
            <p className="dbc-wallet-note">The browser creates and clears the temporary mint signer locally. Only the prepared transaction is passed to Wallet Standard. WELP never requests or stores a wallet seed phrase or wallet private key.</p>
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

      {txResult && <div className="dbc-launch-success"><ShieldCheck size={18} /><div><b>Token launch confirmed</b><span>Mint {shortAddress(txResult.mint)} · Pool {shortAddress(txResult.pool)}</span><a href={explorer('account', txResult.signature)} target="_blank" rel="noreferrer">View confirmed transaction <ExternalLink size={12} /></a></div></div>}

      {!!status?.blockers?.length && <details className="dbc-gates">
        <summary><LockKeyhole size={14} /> Open remaining release gates</summary>
        <ul>{status.blockers.map(item => <li key={item}>{item}</li>)}</ul>
      </details>}
      <p className="dbc-disclaimer">A pool&apos;s migrated flag is not proof of locked liquidity or a security audit. Verify DAMM v2 position and lock accounts independently before relying on graduation state.</p>
    </section>
  );
}
