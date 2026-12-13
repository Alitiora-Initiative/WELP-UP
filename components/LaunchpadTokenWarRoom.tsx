'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Connection } from '@solana/web3.js';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { getPublicRpcUrl } from '@/src/config/launchpad';
import { buildMeteoraSwapTransaction, executeMeteoraTransaction, type PreparedMeteoraTransaction } from '@/lib/meteora-dbc-transactions';
import { buildMeteoraDammV2SwapTransaction, type PreparedDammV2Swap } from '@/lib/meteora-damm-v2';
import { getMeteoraWalletCapability, getTrustWalletAddress, getTrustWalletSolanaProvider, signAndSendWithTrustWallet, type MeteoraWallet, type MeteoraWalletAccount, type TrustWalletSolanaProvider } from '@/lib/meteora-wallet';
import { ArrowLeft, Check, Clock3, Copy, ExternalLink, LockKeyhole, RefreshCw, ShieldCheck, Wallet } from 'lucide-react';
import './launchpad-war-room.css';
import { LaunchpadCandlestickChart } from '@/components/LaunchpadCandlestickChart';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';

type Candle = { time: number; open: number; high: number; low: number; close: number; volumeSol: number };
type Trade = { signature: string; timestamp: number; side: 'buy' | 'sell'; amountTokens: string; amountSol: string; priceSol: string; feeLamports: string };
type Holder = { tokenAccount: string; owner: string | null; amountRaw: string; amountTokens: string };
type Detail = {
  state?: string;
  error?: string;
  pool?: {
    poolAddress: string;
    creator: string;
    tokenDecimals: number;
    fdvSol: string | null;
    baseMint: string;
    baseVault: string;
    quoteVault: string;
    migrated: boolean;
    migrationProgress: number;
    quoteReserveSol: string;
    baseReserveTokens: string;
    spotPriceSol: string | null;
    progressBps: number;
    progressPercent: string;
    activationPoint: string;
    antiSniperActive: boolean;
    antiSniperSlotsRemaining: number;
    antiSniperSecondsEstimate: number;
    currentFeePercent: string | null;
    hasSwap: boolean;
    creatorQuoteFeesSol: string;
    partnerQuoteFeesSol: string;
    protocolQuoteFeesSol: string;
    totalTradingQuoteFeesSol: string;
  };
  security?: {
    mintAuthority: string | null;
    freezeAuthority: string | null;
    mintRevoked: boolean | null;
    freezeRevoked: boolean | null;
    lpLock: string;
    note: string;
  };
  recentTrades?: Trade[];
  candles?: Candle[];
  topHolders?: Holder[];
  updatedAt?: string;
};

function amountToRaw(value: string, decimals: number): string {
  const normalized = value.trim();
  if (!/^(?:0|[1-9]\\d*)(?:\\.\\d+)?$/.test(normalized)) throw new RangeError('Enter a valid positive amount.');
  const [whole, fraction = ''] = normalized.split('.');
  if (fraction.length > decimals) throw new RangeError('This amount supports at most ' + decimals + ' decimal places.');
  const raw = BigInt(whole) * (10n ** BigInt(decimals)) + BigInt((fraction + '0'.repeat(decimals)).slice(0, decimals) || '0');
  if (raw <= 0n) throw new RangeError('The swap input must be greater than zero.');
  return raw.toString();
}

function formatRaw(value: string, decimals: number): string {
  const raw = BigInt(value);
  const scale = 10n ** BigInt(decimals);
  const whole = raw / scale;
  const fraction = (raw % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? whole.toString() + '.' + fraction : whole.toString();
}

function short(value: string) {
  return value.length > 16 ? value.slice(0, 7) + '…' + value.slice(-6) : value;
}

function amount(value: string | undefined) {
  if (value === undefined) return '—';
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-US', { maximumFractionDigits: 6 }) : value;
}

function auditState(value: boolean | null | undefined) {
  return value === true ? 'Verified revoked' : value === false ? 'Authority active' : 'Unknown';
}

export function LaunchpadTokenWarRoom({ mint, initialBuy }: { mint: string; initialBuy: string }) {
  const connected = useConnectedWallet(client);
  const standardWallet = connected?.wallet as unknown as MeteoraWallet | undefined;
  const standardAccount = connected?.account as unknown as MeteoraWalletAccount | undefined;
  const standardAddress = connected?.account.address ?? '';
  const chain = ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
  const standardCapability = getMeteoraWalletCapability(standardWallet, standardAccount, chain);
  const [trustProvider, setTrustProvider] = useState<TrustWalletSolanaProvider | null>(null);
  const [trustAddress, setTrustAddress] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [buySize, setBuySize] = useState(initialBuy);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [mobileView, setMobileView] = useState<'chart' | 'trade' | 'info'>('chart');
  const [preparingSwap, setPreparingSwap] = useState(false);
  const [executingSwap, setExecutingSwap] = useState(false);
  const [preparedSwap, setPreparedSwap] = useState<PreparedMeteoraTransaction | PreparedDammV2Swap | null>(null);
  const [swapQuoteText, setSwapQuoteText] = useState('');
  const [swapStatus, setSwapStatus] = useState('');
  const [swapError, setSwapError] = useState('');
  const activeAddress = standardCapability.supported ? standardAddress : (trustAddress || standardAddress);
  const walletCanSign = (standardCapability.supported && Boolean(standardWallet && standardAccount))
    || Boolean(trustProvider?.signTransaction && trustAddress && trustAddress === activeAddress);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const provider = getTrustWalletSolanaProvider();
      setTrustProvider(provider);
      setTrustAddress(getTrustWalletAddress(provider));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function connectTrustWallet() {
    setSwapError('');
    try {
      const provider = getTrustWalletSolanaProvider();
      if (!provider?.connect) throw new Error('Open WELP UP in Trust Wallet’s iOS DApp browser to connect.');
      const result = await provider.connect();
      const address = result.publicKey ? (typeof result.publicKey === 'string' ? result.publicKey : result.publicKey.toBase58()) : getTrustWalletAddress(provider);
      if (!address) throw new Error('Trust Wallet did not return a Solana account address.');
      setTrustProvider(provider);
      setTrustAddress(address);
    } catch (caught) {
      setSwapError(caught instanceof Error ? caught.message : 'Trust Wallet connection failed.');
    }
  }

  async function prepareSwap() {
    setSwapError('');
    setSwapStatus('');
    setPreparedSwap(null);
    setSwapQuoteText('');
    if (ACTIVE_CLUSTER !== 'devnet') {
      setSwapError('Stage 1 trade execution is restricted to the active Devnet cluster.');
      return;
    }
    if (!pool || !activeAddress || !walletCanSign) {
      setSwapError('Connect a Devnet Wallet Standard or Trust Wallet account with legacy transaction signing.');
      return;
    }
    setPreparingSwap(true);
    try {
      const inputDecimals = migrated ? (side === 'buy' ? 9 : pool.tokenDecimals) : (side === 'buy' ? 9 : pool.tokenDecimals);
      const amountInRaw = amountToRaw(buySize, inputDecimals);
      const connection = new Connection(getPublicRpcUrl('devnet'), 'confirmed');
      const prepared = migrated
        ? await buildMeteoraDammV2SwapTransaction({
            connection,
            dbcPoolAddress: pool.poolAddress,
            payerAddress: activeAddress,
            amountInRaw,
            swapBaseForQuote: side === 'sell',
            slippageBps: 500,
          })
        : await buildMeteoraSwapTransaction({
            connection,
            poolAddress: pool.poolAddress,
            payerAddress: activeAddress,
            amountInRaw,
            swapBaseForQuote: side === 'sell',
            slippageBps: 500,
          });
      setPreparedSwap(prepared);
      const outputDecimals = migrated
        ? (prepared as PreparedDammV2Swap).outputDecimals
        : (side === 'buy' ? pool.tokenDecimals : 9);
      const minimumOut = prepared.minimumAmountOutRaw;
      setSwapQuoteText(minimumOut ? formatRaw(minimumOut, outputDecimals) + (side === 'buy' ? ' tokens' : ' SOL') : 'Minimum output verified by SDK');
      setSwapStatus('Exact transaction simulated successfully. Review the minimum output, then sign in your wallet.');
    } catch (caught) {
      setSwapError(caught instanceof Error ? caught.message : 'The swap quote or simulation failed.');
    } finally {
      setPreparingSwap(false);
    }
  }

  async function executeSwap() {
    if (!preparedSwap || !pool) return;
    setExecutingSwap(true);
    setSwapError('');
    setSwapStatus('');
    try {
      const connection = new Connection(getPublicRpcUrl('devnet'), 'confirmed');
      let signature: string;
      if (standardCapability.supported && standardWallet && standardAccount && standardAddress === activeAddress) {
        signature = await executeMeteoraTransaction({
          connection,
          wallet: standardWallet,
          account: standardAccount,
          chain,
          prepared: preparedSwap,
        });
      } else if (trustProvider?.signTransaction && trustAddress === activeAddress) {
        signature = await signAndSendWithTrustWallet({
          connection,
          provider: trustProvider,
          expectedAddress: trustAddress,
          transaction: preparedSwap.transaction,
          lastValidBlockHeight: preparedSwap.lastValidBlockHeight,
        });
      } else {
        throw new Error('The active wallet no longer exposes the required signing feature. Reconnect and prepare a fresh quote.');
      }
      setSwapStatus('Swap confirmed on Devnet: ' + signature);
      setPreparedSwap(null);
      setSwapQuoteText('');
      await refresh();
    } catch (caught) {
      setSwapError(caught instanceof Error ? caught.message : 'The swap transaction failed.');
    } finally {
      setExecutingSwap(false);
    }
  }

  async function copyMint() {
    try {
      await navigator.clipboard.writeText(mint);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  }

  const solscanCluster = ACTIVE_CLUSTER === 'devnet' ? '?cluster=devnet' : '';

  const refresh = useCallback(async () => {
    try {
      const response = await fetch('/api/pools/' + encodeURIComponent(mint), { cache: 'no-store' });
      const data = await response.json() as Detail;
      setDetail(data);
      setError(response.ok ? '' : (data.error || 'Pool telemetry is unavailable.'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not read pool telemetry.');
    } finally {
      setLoading(false);
    }
  }, [mint]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    const interval = window.setInterval(() => { void refresh(); }, 5_000);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [refresh]);

  const pool = detail?.pool;
  const security = detail?.security;
  const trades = detail?.recentTrades ?? [];
  const migrated = Boolean(pool?.migrated);

  return (
    <main className="wl-war-room" data-mobile-view={mobileView}>
      <div className="wl-war-back"><Link href="/"><ArrowLeft size={14} /> Back to live launchpad</Link><span>{migrated ? 'MIGRATED / DAMM v2' : 'VIRTUAL CURVE / DBC'}</span></div>
      <section className="wl-war-hero">
        <div><div className="wl-war-eyebrow">TOKEN WAR ROOM / ON-CHAIN DATA</div><h1>{short(mint)}</h1><p>Pool and mint state are read from Helius RPC. Every balance, reserve, trade and authority status is derived from chain data.</p></div>
        <a href={'https://solscan.io/token/' + encodeURIComponent(mint) + solscanCluster} target="_blank" rel="noreferrer" className="wl-war-explorer">View on Solscan <ExternalLink size={13} /></a>
      </section>

      <section className="wl-war-ca" aria-label="Token contract address">
        <div><span>CONTRACT ADDRESS · {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span><code title={mint}>{mint}</code></div>
        <button type="button" onClick={() => void copyMint()} aria-live="polite">
          {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy CA'}
        </button>
      </section>

      <div className="wl-war-mobile-tabs" role="tablist" aria-label="Token terminal views">
        <button type="button" role="tab" aria-selected={mobileView === 'chart'} className={mobileView === 'chart' ? 'active' : ''} onClick={() => setMobileView('chart')}>Chart</button>
        <button type="button" role="tab" aria-selected={mobileView === 'trade'} className={mobileView === 'trade' ? 'active' : ''} onClick={() => setMobileView('trade')}>Buy / Sell</button>
        <button type="button" role="tab" aria-selected={mobileView === 'info'} className={mobileView === 'info' ? 'active' : ''} onClick={() => setMobileView('info')}>Trades &amp; Info</button>
      </div>

      {error ? <div className="wl-war-error" role="alert">{error}</div> : null}
      {pool ? (
        <>
          <section className="wl-war-kpis">
            <div><small>SPOT PRICE</small><strong>{pool.spotPriceSol ? amount(pool.spotPriceSol) + ' SOL' : 'Unavailable'}</strong></div>
            <div><small>QUOTE RESERVE</small><strong>{amount(pool.quoteReserveSol)} SOL</strong></div>
            <div><small>BASE RESERVE</small><strong>{amount(pool.baseReserveTokens)}</strong></div>
            <div><small>MIGRATION PROGRESS</small><strong>{pool.migrated ? 'Migrated' : pool.progressPercent + '%'}</strong></div>
          </section>
          <section className="wl-war-main-grid">
            <div className="wl-war-panel wl-chart-panel">
              <div className="wl-war-panel-head"><div><span>LIVE TRADE HISTORY</span><h2>Price action</h2></div><span className="wl-onchain-tag"><i /> RPC VERIFIED</span></div>
              <LaunchpadCandlestickChart mint={mint} />
              <div className="wl-chart-foot"><span>5-second poll · multi-interval on-chain OHLCV</span><span>Source: pool vault token balance deltas</span></div>
            </div>
            <aside className="wl-war-panel wl-swap-panel">
              <div className="wl-war-panel-head"><div><span>TRADE TERMINAL</span><h2>{migrated ? 'DAMM v2 route' : 'DBC curve route'}</h2></div><Wallet size={17} /></div>
              <div className="wl-side-toggle"><button type="button" className={side === 'buy' ? 'active' : ''} onClick={() => setSide('buy')}>Buy</button><button type="button" className={side === 'sell' ? 'active' : ''} onClick={() => setSide('sell')}>Sell</button></div>
              <label className="wl-trade-amount"><span>{side === 'buy' ? 'Spend SOL' : 'Token amount'}</span><input value={buySize} onChange={(event) => setBuySize(event.target.value)} inputMode="decimal" /></label>
              <div className="wl-trade-meta"><span>Quote mode</span><b>{migrated ? 'Meteora DAMM v2 quote and swap' : 'Meteora DBC quote required'}</b></div>
              <button type="button" className="wl-trade-disabled" onClick={() => void prepareSwap()} disabled={preparingSwap || executingSwap || !pool || !activeAddress}>{preparingSwap ? 'Building & simulating…' : 'Get quote & simulate'} <RefreshCw size={14} /></button>
              {swapQuoteText ? <div className="wl-trade-meta"><span>Minimum output (after 5% slippage bound)</span><b>{swapQuoteText}</b></div> : null}
              {swapStatus ? <p className="wl-trade-reason" role="status">{swapStatus}</p> : null}
              {swapError ? <p className="wl-war-error" role="alert">{swapError}</p> : null}
              {preparedSwap ? <button type="button" className="wl-trade-disabled is-ready" onClick={() => void executeSwap()} disabled={executingSwap}>{executingSwap ? 'Waiting for wallet / confirmation…' : (side === 'buy' ? 'Sign & buy' : 'Sign & sell')} <Wallet size={14} /></button> : null}
              {!activeAddress && trustProvider?.connect ? <button type="button" className="wl-trade-disabled" onClick={() => void connectTrustWallet()}>Connect Trust Wallet <Wallet size={14} /></button> : null}
              <p className="wl-trade-reason">{migrated ? 'Graduated liquidity is traded through the DAMM v2 SDK pool derived from the migrated DBC configuration. The route is simulated before wallet approval.' : 'Trades are quoted and built using Meteora DBC swapQuote2 / swap2. The exact transaction is simulated before wallet approval. No server-side private key is used.'}</p>
            </aside>
          </section>

          {!migrated && pool.antiSniperActive ? <section className="wl-anti-sniper-banner"><Clock3 size={16} /><div><strong>Anti-sniper fee window active</strong><span>Current scheduled fee: {pool.currentFeePercent ?? '—'}% · {pool.antiSniperSlotsRemaining} slots remain (approximately {Math.ceil(pool.antiSniperSecondsEstimate)} seconds at 0.4 seconds per slot). Slot count is authoritative; seconds are an estimate.</span></div></section> : null}
          <section className="wl-war-progress-panel">
            <div className="wl-war-panel-head"><div><span>GRADUATION TRACKER</span><h2>{migrated ? 'Curve migrated to DAMM v2' : 'Bonding curve progress'}</h2></div><strong>{migrated ? '100%' : pool.progressPercent + '%'}</strong></div>
            <div className="wl-war-progress-track"><span style={{ width: (migrated ? 100 : Math.min(100, pool.progressBps / 100)) + '%' }} /></div>
            <p>{migrated ? 'DBC state confirms migration. The post-migration DAMM v2 position and LP-lock allocation are shown as unverified until the DAMM v2 position/escrow accounts are independently decoded.' : 'Migration readiness is based on the on-chain quote reserve and configured quote threshold.'}</p>
          </section>

          <section className="wl-war-lower-grid">
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>LIVE SWAP TAPE</span><h2>Recent trades</h2></div><span>{trades.length}</span></div>
              <div className="wl-trade-tape">
                {trades.length ? trades.slice(0, 20).map((trade) => (
                  <div className="wl-trade-row" key={trade.signature}>
                    <b className={trade.side === 'buy' ? 'is-buy' : 'is-sell'}>{trade.side.toUpperCase()}</b>
                    <span>{trade.amountTokens} tokens</span>
                    <strong>{trade.amountSol} SOL</strong>
                    <a href={'https://solscan.io/tx/' + encodeURIComponent(trade.signature) + solscanCluster} target="_blank" rel="noreferrer" aria-label="View trade transaction"><ExternalLink size={12} /></a>
                  </div>
                )) : <div className="wl-war-empty">No parsed swaps for this pool yet.</div>}
              </div>
            </div>
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>SECURITY / MINT AUTHORITIES</span><h2>On-chain checks</h2></div><ShieldCheck size={17} /></div>
              <div className="wl-audit-list">
                <div><span>Mint authority revoked</span><strong>{auditState(security?.mintRevoked)}</strong></div>
                <div><span>Freeze authority revoked</span><strong>{auditState(security?.freezeRevoked)}</strong></div>
                <div><span>DAMM v2 LP lock</span><strong>{security?.lpLock ?? 'Unknown'}</strong></div>
              </div>
              <p className="wl-audit-note">{security?.note ?? 'Security metadata not available.'}</p>
            </div>
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>TOP HOLDERS</span><h2>Largest token accounts</h2></div><Wallet size={16} /></div>
              <div className="wl-holder-list">
                {(detail?.topHolders ?? []).slice(0, 10).map((holder) => (
                  <div key={holder.tokenAccount}><span>{holder.owner ? short(holder.owner) : short(holder.tokenAccount)}</span><b>{amount(holder.amountTokens)}</b></div>
                ))}
                {!detail?.topHolders?.length ? <div className="wl-war-empty">No holder accounts were returned by RPC.</div> : null}
              </div>
            </div>
            <div className="wl-war-panel">
              <div className="wl-war-panel-head"><div><span>FEE ACCOUNTING</span><h2>Accrued quote fees</h2></div><Clock3 size={16} /></div>
              <div className="wl-audit-list">
                <div><span>Creator accrued</span><strong>{amount(pool.creatorQuoteFeesSol)} SOL</strong></div>
                <div><span>Partner accrued</span><strong>{amount(pool.partnerQuoteFeesSol)} SOL</strong></div>
                <div><span>Protocol accrued</span><strong>{amount(pool.protocolQuoteFeesSol)} SOL</strong></div>
                <div><span>LP fees total (net of protocol)</span><strong>{amount(pool.totalTradingQuoteFeesSol)} SOL</strong></div>
              </div>
              <p className="wl-audit-note">Balances are read from the DBC pool state. They are not proof that a claim transaction can currently execute.</p>
            </div>
          </section>
        </>
      ) : loading ? <div className="wl-war-loading"><RefreshCw size={18} /> Reading DBC pool state…</div> : <div className="wl-war-error">No verified DBC pool telemetry is available for this mint.</div>}
    </main>
  );
}
