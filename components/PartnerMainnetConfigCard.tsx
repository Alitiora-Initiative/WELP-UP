'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, ShieldCheck, Wallet } from 'lucide-react';
import {
  BaseFeeMode,
  DynamicBondingCurveClient,
} from '@meteora-ag/dynamic-bonding-curve-sdk';
import { NATIVE_MINT } from '@solana/spl-token';
import {
  ComputeBudgetProgram,
  Connection,
  Keypair,
  PublicKey,
  SystemInstruction,
  SystemProgram,
  type Transaction,
} from '@solana/web3.js';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import {
  getMeteoraWalletCapability,
  signAndSendMeteoraTransaction,
  simulateMeteoraLegacyTransaction,
  type MeteoraWallet,
  type MeteoraWalletAccount,
} from '@/lib/meteora-wallet';
import { buildWelpCurveConfig, WELP_CURVE_TARGETS } from '@/lib/launchpad/meteora-config';
import { METEORA_DBC_POOL_CONFIG_DATA_SIZE } from '@/lib/meteora-dbc';
import { getRpcUrl, MAINNET_DBC_CONFIG, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

const MAINNET_CHAIN = 'solana:mainnet';
const STORAGE_KEY = 'welpup:mainnet-dbc-config:' + PARTNER_FEE_CLAIMER;
const CONFIG_EXPLORER = 'https://explorer.solana.com/address/';

type TrustSolanaProvider = {
  isTrust?: boolean;
  isTrustWallet?: boolean;
  publicKey?: PublicKey | string | null;
  connect?: () => Promise<{ publicKey?: PublicKey | string }>;
  signTransaction?: (transaction: Transaction) => Promise<Transaction>;
  signAndSendTransaction?: (
    transaction: Transaction,
    options?: { skipPreflight?: boolean; preflightCommitment?: 'processed' | 'confirmed' | 'finalized'; maxRetries?: number },
  ) => Promise<{ signature: string }>;
};

declare global {
  interface Window {
    trustwallet?: {
      solana?: TrustSolanaProvider;
    };
    solana?: TrustSolanaProvider;
  }
}

function addressString(value: PublicKey | string | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return typeof value.toBase58 === 'function' ? value.toBase58() : '';
}

/** Trust's DApp browser and extension can expose different Solana globals. */
function getTrustSolanaProvider(): TrustSolanaProvider | null {
  const appProvider = window.trustwallet?.solana;
  if (appProvider) return appProvider;
  const browserProvider = window.solana;
  return browserProvider?.isTrust === true || browserProvider?.isTrustWallet === true
    ? browserProvider
    : null;
}

function formatSol(lamports: number): string {
  return (lamports / 1_000_000_000).toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}

function getConfigRent(transaction: Transaction, configAddress: PublicKey): number | null {
  for (const instruction of transaction.instructions) {
    if (!instruction.programId.equals(SystemProgram.programId)) continue;
    try {
      const decoded = SystemInstruction.decodeCreateAccount(instruction);
      if (decoded.newAccountPubkey.equals(configAddress)) return decoded.lamports;
    } catch {
      // This is another System Program instruction, not the config allocation.
    }
  }
  return null;
}

function configMatchesTargets(
  config: Awaited<ReturnType<DynamicBondingCurveClient['state']['getPoolConfig']>>,
  expectedFeeClaimer: PublicKey,
  expectedThreshold: string,
): boolean {
  if (!config || !config.feeClaimer.equals(expectedFeeClaimer)) return false;
  return config.quoteMint.equals(NATIVE_MINT)
    && config.leftoverReceiver.equals(expectedFeeClaimer)
    && config.migrationOption === 1
    && config.migrationFeePercentage === 0
    && config.creatorMigrationFeePercentage === 0
    && config.migrationQuoteThreshold.toString() === expectedThreshold
    && config.collectFeeMode === 0
    && config.activationType === 0
    && config.tokenDecimal === WELP_CURVE_TARGETS.baseDecimals
    && config.tokenType === 0
    && config.quoteTokenFlag === 0
    && config.fixedTokenSupplyFlag === 1
    && config.tokenUpdateAuthority === 1
    && config.preMigrationTokenSupply.toString() === '1000000000000000'
    && config.postMigrationTokenSupply.toString() === '1000000000000000'
    && config.transferFeeFlag === 0
    && config.transferFeeBasisPoints === 0
    && config.enableFirstSwapWithMinFee === 0
    && config.poolCreationFee.toString() === '10000000'
    && config.poolFees.dynamicFee.initialized === 0
    && config.partnerLiquidityVestingInfo.vestingPercentage === 0
    && config.creatorLiquidityVestingInfo.vestingPercentage === 0
    && config.poolFees.baseFee.baseFeeMode === BaseFeeMode.FeeSchedulerExponential
    && config.poolFees.baseFee.firstFactor === WELP_CURVE_TARGETS.feePeriods
    && config.poolFees.baseFee.secondFactor.toString() === String(WELP_CURVE_TARGETS.periodFrequencySlots)
    && config.poolFees.baseFee.thirdFactor.toString() === String(WELP_CURVE_TARGETS.reductionFactor)
    && config.creatorTradingFeePercentage === WELP_CURVE_TARGETS.creatorTradingFeePercent
    && config.partnerPermanentLockedLiquidityPercentage === WELP_CURVE_TARGETS.partnerPermanentLockedLiquidityPercent
    && config.creatorPermanentLockedLiquidityPercentage === WELP_CURVE_TARGETS.creatorPermanentLockedLiquidityPercent
    && config.partnerLiquidityPercentage === 0
    && config.creatorLiquidityPercentage === 0;
}

async function copyText(value: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return;
  }
  const field = document.createElement('textarea');
  field.value = value;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('Clipboard access was not available. Select and copy the address manually.');
}

export function PartnerMainnetConfigCard() {
  const connected = useConnectedWallet(client);
  const [trustProvider, setTrustProvider] = useState<TrustSolanaProvider | null>(null);
  const [trustAddress, setTrustAddress] = useState('');
  const [createdAddress, setCreatedAddress] = useState('');
  const [rentLamports, setRentLamports] = useState<number | null>(null);
  const [networkFeeLamports, setNetworkFeeLamports] = useState<number | null>(null);
  const [loadingSaved, setLoadingSaved] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied'>('idle');
  const [error, setError] = useState('');
  const [signature, setSignature] = useState('');

  const partner = useMemo(() => new PublicKey(PARTNER_FEE_CLAIMER), []);
  const rpc = useMemo(() => new Connection(getRpcUrl('mainnet-beta'), 'confirmed'), []);
  const standardWallet = connected?.wallet as unknown as MeteoraWallet | undefined;
  const standardAccount = connected?.account as unknown as MeteoraWalletAccount | undefined;
  const standardAddress = connected?.account.address ?? '';
  const standardCapability = connected
    ? getMeteoraWalletCapability(standardWallet, standardAccount, MAINNET_CHAIN)
    : getMeteoraWalletCapability(null, null, MAINNET_CHAIN);

  const trustCanSign = trustAddress === PARTNER_FEE_CLAIMER
    && Boolean(trustProvider?.signAndSendTransaction || trustProvider?.signTransaction);
  const standardCanSign = standardAddress === PARTNER_FEE_CLAIMER
    && standardCapability.supported;
  const activeAddress = standardAddress === PARTNER_FEE_CLAIMER
    ? standardAddress
    : trustAddress === PARTNER_FEE_CLAIMER
      ? trustAddress
      : '';
  const canSignMainnetConfig = standardCanSign || trustCanSign;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const provider = getTrustSolanaProvider();
      setTrustProvider(provider);
      if (provider?.publicKey) setTrustAddress(addressString(provider.publicKey));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const verifySavedAddress = useCallback(async (address: string) => {
    const parsed = new PublicKey(address);
    const sdk = new DynamicBondingCurveClient(rpc, 'confirmed');
    const state = await sdk.state.getPoolConfig(parsed);
    const expected = buildWelpCurveConfig();
    if (!configMatchesTargets(state, partner, expected.config.migrationQuoteThreshold.toString())) {
      throw new Error('The saved address is not a verified WELP Mainnet PoolConfig for the configured partner wallet.');
    }
    setCreatedAddress(parsed.toBase58());
  }, [partner, rpc]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (MAINNET_DBC_CONFIG.trim()) {
        setLoadingSaved(false);
        return;
      }
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setLoadingSaved(false);
        return;
      }
      void verifySavedAddress(saved)
        .catch(() => window.localStorage.removeItem(STORAGE_KEY))
        .finally(() => setLoadingSaved(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [verifySavedAddress]);

  const connectTrustWallet = useCallback(async () => {
    setError('');
    setConnecting(true);
    try {
      const provider = getTrustSolanaProvider();
      if (!provider?.connect) {
        throw new Error('Open welpup.fun inside Trust Wallet’s in-app DApp browser, or connect a Mainnet Wallet Standard wallet from the site header.');
      }
      const result = await provider.connect();
      const address = addressString(result.publicKey ?? provider.publicKey);
      setTrustProvider(provider);
      setTrustAddress(address);
      if (address !== PARTNER_FEE_CLAIMER) {
        throw new Error('The connected Trust Wallet address does not match PARTNER_FEE_CLAIMER. Switch to the configured partner account in Trust Wallet.');
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Trust Wallet could not connect to Mainnet.');
    } finally {
      setConnecting(false);
    }
  }, []);

  const createConfig = useCallback(async () => {
    setError('');
    setSignature('');
    setCopyState('idle');
    setCreating(true);
    let configSigner: Keypair | null = null;
    try {
      const payerAddress = activeAddress;
      if (payerAddress !== PARTNER_FEE_CLAIMER) {
        throw new Error('Connect the configured partner wallet before creating the Mainnet PoolConfig.');
      }

      const built = buildWelpCurveConfig();
      configSigner = Keypair.generate();
      const clientForMainnet = new DynamicBondingCurveClient(rpc, 'confirmed');
      const transaction = await clientForMainnet.partner.createConfig2({
        config: configSigner.publicKey,
        feeClaimer: partner,
        leftoverReceiver: partner,
        payer: partner,
        quoteMint: NATIVE_MINT,
        ...built.config,
      });

      transaction.instructions.unshift(ComputeBudgetProgram.setComputeUnitLimit({ units: 500_000 }));
      const latest = await rpc.getLatestBlockhash('confirmed');
      transaction.feePayer = partner;
      transaction.recentBlockhash = latest.blockhash;
      transaction.lastValidBlockHeight = latest.lastValidBlockHeight;
      transaction.partialSign(configSigner);

      const rent = getConfigRent(transaction, configSigner.publicKey)
        ?? await rpc.getMinimumBalanceForRentExemption(METEORA_DBC_POOL_CONFIG_DATA_SIZE, 'confirmed');
      if (!Number.isSafeInteger(rent) || rent <= 0) {
        throw new Error('Mainnet RPC did not return a valid PoolConfig rent-exemption amount. No wallet prompt was opened.');
      }
      setRentLamports(rent);

      const feeQuote = await rpc.getFeeForMessage(transaction.compileMessage(), 'confirmed');
      if (feeQuote.value === null) {
        throw new Error('Mainnet RPC did not return a transaction fee estimate. No wallet prompt was opened.');
      }
      setNetworkFeeLamports(feeQuote.value);

      await simulateMeteoraLegacyTransaction(rpc, transaction);

      let txSignature = '';
      if (standardAddress === PARTNER_FEE_CLAIMER && standardCapability.supported && standardWallet && standardAccount) {
        const result = await signAndSendMeteoraTransaction({
          wallet: standardWallet,
          account: standardAccount,
          chain: MAINNET_CHAIN,
          transaction: transaction.serialize({ requireAllSignatures: false, verifySignatures: false }),
        });
        txSignature = result.signature;
      } else if (trustAddress === PARTNER_FEE_CLAIMER && trustProvider) {
        if (trustProvider.signTransaction) {
          // Sign in Trust Wallet, then broadcast through the explicitly selected
          // Mainnet RPC. This prevents a wallet-side default cluster from
          // changing where this reviewed Mainnet transaction is submitted.
          const signed = await trustProvider.signTransaction(transaction);
          if (!signed.verifySignatures()) {
            throw new Error('Trust Wallet returned an invalid or incomplete transaction signature. Nothing was broadcast. Reconnect the partner wallet and try again.');
          }
          txSignature = await rpc.sendRawTransaction(signed.serialize(), {
            skipPreflight: false,
            preflightCommitment: 'confirmed',
            maxRetries: 3,
          });
        } else if (trustProvider.signAndSendTransaction) {
          const result = await trustProvider.signAndSendTransaction(transaction, {
            skipPreflight: false,
            preflightCommitment: 'confirmed',
            maxRetries: 3,
          });
          txSignature = result.signature;
        } else {
          throw new Error('Trust Wallet does not expose a Solana transaction signing method in this browser.');
        }
      } else {
        throw new Error('The connected partner account does not expose Mainnet transaction signing. Connect Trust Wallet in its DApp browser or use a Mainnet Wallet Standard account.');
      }

      const confirmation = await rpc.confirmTransaction({
        signature: txSignature,
        blockhash: latest.blockhash,
        lastValidBlockHeight: latest.lastValidBlockHeight,
      }, 'confirmed');
      if (confirmation.value.err) {
        throw new Error('Mainnet PoolConfig transaction failed: ' + JSON.stringify(confirmation.value.err));
      }

      const confirmed = await clientForMainnet.state.getPoolConfig(configSigner.publicKey);
      if (!configMatchesTargets(confirmed, partner, built.config.migrationQuoteThreshold.toString())) {
        throw new Error('The transaction confirmed, but the resulting PoolConfig failed the WELP on-chain configuration checks.');
      }

      const address = configSigner.publicKey.toBase58();
      setCreatedAddress(address);
      setSignature(txSignature);
      window.localStorage.setItem(STORAGE_KEY, address);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Mainnet PoolConfig initialization failed.');
    } finally {
      configSigner?.secretKey.fill(0);
      setCreating(false);
    }
  }, [
    activeAddress,
    partner,
    rpc,
    standardAccount,
    standardAddress,
    standardCapability,
    standardWallet,
    trustAddress,
    trustProvider,
  ]);

  const copyAddress = useCallback(async () => {
    if (!createdAddress) return;
    try {
      await copyText(createdAddress);
      setCopyState('copied');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Address copy failed.');
    }
  }, [createdAddress]);

  if (MAINNET_DBC_CONFIG.trim()) return null;

  // The full admin card is intentionally private to the configured partner
  // wallet. In Trust Wallet's DApp browser, the small connect action below
  // is only a gateway to reveal the card after the exact address is verified.
  if (!activeAddress) {
    if (!trustProvider?.connect) return null;
    return (
      <div className="wl-admin-partner-connect" aria-live="polite">
        <button type="button" onClick={() => void connectTrustWallet()} disabled={connecting}>
          <Wallet size={15} /> {connecting ? 'Connecting Trust Wallet…' : 'Connect partner Trust Wallet'}
        </button>
        {error ? <div className="wl-admin-config-error" role="alert">{error}</div> : null}
      </div>
    );
  }

  if (activeAddress !== PARTNER_FEE_CLAIMER) return null;

  return (
    <section className="wl-admin-config-card" aria-labelledby="wl-admin-config-title">
      <div className="wl-admin-config-head">
        <span className="wl-admin-config-icon"><ShieldCheck size={18} /></span>
        <div>
          <span className="wl-admin-config-kicker">PARTNER ADMIN / MAINNET</span>
          <h2 id="wl-admin-config-title">Admin: Initialize Mainnet DBC Config</h2>
          <p>Creates the reusable Meteora DBC PoolConfig. Your wallet remains the fee claimer and signs the transaction directly.</p>
        </div>
      </div>

      <div className="wl-admin-config-economics">
            <div><span>Graduation target</span><b>35 SOL quote reserve</b></div>
            <div><span>Pool creation fee</span><b>0.01 SOL (0.009 / 0.001)</b></div>
            <div><span>Anti-sniper schedule</span><b>20% → ~0.9945% / 120 slots</b></div>
            <div><span>Creator / partner fees</span><b>50% / 50% of net fees</b></div>
            <div><span>DAMM v2 LP target</span><b>50% creator / 50% partner permanent-lock split</b></div>
            <div><span>Fee claimer</span><b>{PARTNER_FEE_CLAIMER}</b></div>
          </div>

          {createdAddress ? (
            <div className="wl-admin-config-created" aria-live="polite">
              <div className="wl-admin-config-success"><Check size={16} /> Mainnet PoolConfig verified on-chain</div>
              <code>{createdAddress}</code>
              <button className="wl-admin-copy-button" type="button" onClick={() => void copyAddress()}>
                {copyState === 'copied' ? <Check size={18} /> : <Copy size={18} />}
                {copyState === 'copied' ? 'Copied!' : 'Copy Address'}
              </button>
              <a href={CONFIG_EXPLORER + createdAddress} target="_blank" rel="noreferrer">View Mainnet account <ExternalLink size={13} /></a>
              <p>Paste this public address into <code>MAINNET_DBC_CONFIG</code> in <code>src/config/launchpad.ts</code>, then deploy the update to activate WELP Mainnet pool discovery.</p>
              {signature ? <a href={'https://explorer.solana.com/tx/' + signature} target="_blank" rel="noreferrer">View initialization transaction <ExternalLink size={13} /></a> : null}
            </div>
          ) : (
            <>
              <div className="wl-admin-config-cost">
                <span>Estimated config rent</span>
                <strong>{rentLamports === null ? 'Calculated before approval' : formatSol(rentLamports) + ' SOL'}</strong>
                <small>{networkFeeLamports === null ? 'Expected: about 0.008185 SOL account rent plus a 0.005 SOL gas reserve (about 0.013185 SOL total). The planning budget is approximately $0.86 with headroom. WELP calculates the actual rent and transaction fee from the exact transaction before wallet approval.' : 'Live transaction fee ≈ ' + formatSol(networkFeeLamports) + ' SOL. Expected planning reserve: about 0.008185 SOL rent + 0.005 SOL gas buffer; estimated total is checked before you approve. Account rent may be refundable only if the account is later closed under program rules.'}</small>
              </div>
              {canSignMainnetConfig ? (
                <button className="wl-admin-create-button" type="button" onClick={() => void createConfig()} disabled={creating || loadingSaved}>
                  <ShieldCheck size={18} /> {creating ? 'Building, simulating & awaiting wallet…' : 'Create Mainnet DBC Config'}
                </button>
              ) : (
                <div className="wl-admin-config-signing">
                  <p>The matching account is connected, but this session does not expose a Mainnet signing feature.</p>
                  <button type="button" onClick={() => void connectTrustWallet()} disabled={connecting}>
                    <Wallet size={16} /> {connecting ? 'Connecting…' : 'Connect Trust Wallet for Mainnet signing'}
                  </button>
                  <small>Open this page inside Trust Wallet’s iOS DApp browser for the native Solana signing provider, or switch the site wallet connection to Mainnet.</small>
                </div>
              )}
            </>
          )}

      {loadingSaved ? <div className="wl-admin-config-status">Checking the saved Mainnet config address…</div> : null}
      {error ? <div className="wl-admin-config-error" role="alert">{error}</div> : null}
      <div className="wl-admin-config-footer">Mainnet only · Wallet signature required · No seed phrase or private key is sent to WELP</div>
    </section>
  );
}
