'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, RefreshCw, Wallet } from 'lucide-react';
import { Connection } from '@solana/web3.js';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { PartnerMainnetConfigCard } from '@/components/PartnerMainnetConfigCard';
import { ACTIVE_CLUSTER, PARTNER_FEE_CLAIMER, getPublicRpcUrl } from '@/src/config/launchpad';
import {
  buildMeteoraCreatorFeeClaim,
  buildMeteoraPartnerFeeClaim,
  executeMeteoraTransaction,
} from '@/lib/meteora-dbc-transactions';
import {
  getMeteoraWalletCapability,
  getTrustWalletAddress,
  getTrustWalletSolanaProvider,
  signAndSendWithTrustWallet,
  type MeteoraWallet,
  type MeteoraWalletAccount,
  type TrustWalletSolanaProvider,
} from '@/lib/meteora-wallet';
import './launchpad-rewards.css';

type PoolFee = {
  poolAddress: string;
  creator: string;
  baseMint: string;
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

export function LaunchpadRewards() {
  const connected = useConnectedWallet(client);
  const standardWallet = connected?.wallet as unknown as MeteoraWallet | undefined;
  const standardAccount = connected?.account as unknown as MeteoraWalletAccount | undefined;
  const standardAddress = connected?.account.address ?? '';
  const chain = ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
  const standardCapability = getMeteoraWalletCapability(standardWallet, standardAccount, chain);
  const [trustProvider, setTrustProvider] = useState<TrustWalletSolanaProvider | null>(null);
  const [trustAddress, setTrustAddress] = useState('');
  const [feed, setFeed] = useState<Feed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updated, setUpdated] = useState('');
  const [claiming, setClaiming] = useState('');
  const [claimMessage, setClaimMessage] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const provider = getTrustWalletSolanaProvider();
      setTrustProvider(provider);
      setTrustAddress(getTrustWalletAddress(provider));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const activeAddress = standardAddress || trustAddress;

  async function connectTrustWallet() {
    setError('');
    try {
      const provider = getTrustWalletSolanaProvider();
      if (!provider?.connect) throw new Error('Open WELP UP inside Trust Wallet’s iOS DApp browser to connect.');
      const result = await provider.connect();
      const address = result.publicKey
        ? (typeof result.publicKey === 'string' ? result.publicKey : result.publicKey.toBase58())
        : getTrustWalletAddress(provider);
      if (!address) throw new Error('Trust Wallet did not return a Solana account address.');
      setTrustProvider(provider);
      setTrustAddress(address);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Trust Wallet connection failed.');
    }
  }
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

  async function claimPoolFee(pool: PoolFee, role: 'creator' | 'partner') {
    const claimKey = role + ':' + pool.baseMint;
    setClaiming(claimKey);
    setClaimMessage('');
    setError('');
    try {
      if (ACTIVE_CLUSTER !== 'devnet') throw new Error('Stage 1 claim execution is restricted to the configured Devnet cluster.');
      if (!activeAddress) throw new Error('Connect the creator or configured partner wallet before claiming fees.');
      const connection = new Connection(getPublicRpcUrl('devnet'), 'confirmed');
      const prepared = role === 'creator'
        ? await buildMeteoraCreatorFeeClaim({ connection, poolAddress: pool.poolAddress, payerAddress: activeAddress })
        : await buildMeteoraPartnerFeeClaim({ connection, poolAddress: pool.poolAddress, payerAddress: activeAddress });
      let signature: string;
      if (standardCapability.supported && standardWallet && standardAccount && standardAddress === activeAddress) {
        signature = await executeMeteoraTransaction({
          connection,
          wallet: standardWallet,
          account: standardAccount,
          chain,
          prepared,
        });
      } else if (trustProvider?.signTransaction && trustAddress === activeAddress) {
        signature = await signAndSendWithTrustWallet({
          connection,
          provider: trustProvider,
          expectedAddress: trustAddress,
          transaction: prepared.transaction,
          lastValidBlockHeight: prepared.lastValidBlockHeight,
        });
      } else {
        throw new Error('The connected account does not expose a supported Wallet Standard or Trust Wallet legacy-signing feature.');
      }
      setClaimMessage(role + ' fee claim confirmed for ' + short(pool.baseMint) + ': ' + signature);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The fee claim failed.');
    } finally {
      setClaiming('');
    }
  }

  return (
    <main className="wl-rewards-page">
      <div className="wl-rewards-head"><div><div className="wl-rewards-eyebrow">DBC / FEE TELEMETRY</div><h1>Creator & <span>partner rewards.</span></h1><p>Accrued fee balances are read from live DBC PoolState accounts. Claim transactions are built locally, simulated against Devnet, and signed by the connected creator or partner wallet.</p></div><button type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={13} /> Refresh</button></div>
      {error ? <div className="wl-rewards-error" role="alert">{error}</div> : null}
      {claimMessage ? <div className="wl-rewards-success" role="status">{claimMessage}</div> : null}
      {feed?.state === 'not_configured' ? <div className="wl-rewards-error">The active cluster PoolConfig address is empty; no fee accounts can be discovered yet.</div> : null}
      {!activeAddress && trustProvider?.connect ? <button type="button" className="wl-reward-claim-button wl-reward-connect-wallet" onClick={() => void connectTrustWallet()}>Connect Trust Wallet to claim</button> : null}
      <PartnerMainnetConfigCard />
      <section className="wl-rewards-summary">
        <div><small>CREATOR FEES ACCRUED</small><strong>{sol(creator)} SOL</strong><span>From creatorQuoteFee in on-chain pool state</span></div>
        <div><small>PARTNER FEES ACCRUED</small><strong>{sol(partner)} SOL</strong><span>From partnerQuoteFee in on-chain pool state</span></div>
        <div><small>PROTOCOL FEES</small><strong>{sol(protocol)} SOL</strong><span>Protocol share; not partner claimable</span></div>
        <div><small>LP FEES TOTAL</small><strong>{sol(total)} SOL</strong><span>Lifetime DBC creator/partner fees, net of protocol share</span></div>
      </section>
      <section className="wl-reward-actions">
        <article><div><Wallet size={17} /><span>CREATOR CLAIM</span></div><h2>Claim your coin fees</h2><p>Only the creator wallet recorded in each DBC pool can claim that pool’s creator fee balance.</p><small>Connected wallet: {activeAddress ? short(activeAddress) : 'Not connected'}</small></article>
        <article><div><Wallet size={17} /><span>PARTNER CLAIM</span></div><h2>Partner fee collection</h2><p>Partner claims require the configured PoolConfig fee claimer. WELP never stores a wallet private key.</p><small>Authorized partner: {short(PARTNER_FEE_CLAIMER)}</small></article>
      </section>
      {feed?.truncated ? <div className="wl-rewards-error">Fee totals are limited to the first 250 discovered pools. The RPC discovery endpoint returned a truncated pool list; totals below are partial.</div> : null}
      <section className="wl-reward-pools">
        <div className="wl-reward-section-head"><div><span>ON-CHAIN FEE DETAIL</span><h2>Pools and accrued SOL</h2></div><small>{pools.length} pools · updated {updated || '—'}</small></div>
        {pools.length ? pools.map((pool) => {
          const canCreator = activeAddress === pool.creator && BigInt(pool.creatorQuoteFeeRaw) > 0n;
          const canPartner = activeAddress === PARTNER_FEE_CLAIMER && BigInt(pool.partnerQuoteFeeRaw) > 0n;
          return (
            <div className="wl-reward-pool-row" key={pool.baseMint}>
              <div><strong>{short(pool.baseMint)}</strong><small>{pool.migrated ? 'DAMM v2 migrated' : 'DBC curve'}</small></div>
              <div><small>CREATOR</small><b>{sol(BigInt(pool.creatorQuoteFeeRaw))} SOL</b></div>
              <div><small>PARTNER</small><b>{sol(BigInt(pool.partnerQuoteFeeRaw))} SOL</b></div>
              <div className="wl-reward-claim-actions">
                {canCreator ? <button type="button" className="wl-reward-claim-button" disabled={Boolean(claiming)} onClick={() => void claimPoolFee(pool, 'creator')}>{claiming === 'creator:' + pool.baseMint ? 'Simulating…' : 'Claim creator'}</button> : null}
                {canPartner ? <button type="button" className="wl-reward-claim-button" disabled={Boolean(claiming)} onClick={() => void claimPoolFee(pool, 'partner')}>{claiming === 'partner:' + pool.baseMint ? 'Simulating…' : 'Claim partner'}</button> : null}
                {!canCreator && !canPartner && (BigInt(pool.creatorQuoteFeeRaw) > 0n || BigInt(pool.partnerQuoteFeeRaw) > 0n) ? <small>{activeAddress ? 'Connected wallet is not the creator or partner fee claimer.' : 'Connect the matching wallet to claim.'}</small> : null}
              </div>
              <Link href={'/token/' + pool.baseMint} aria-label="Open token war room"><ArrowUpRight size={14} /></Link>
            </div>
          );
        }) : <div className="wl-rewards-empty">{loading ? 'Reading live DBC fee state…' : 'No verified fee-bearing pools were returned by RPC.'}</div>}
      </section>
      <p className="wl-rewards-note">Each claim is a separate wallet-approved transaction. The exact DBC claim message is simulated before the wallet prompt, and the pool fee state is refreshed after confirmation. Creator and partner claims are not available for base-token fees when the pool’s configured token account receiver cannot be settled through the standard token path.</p>
    </main>
  );
}