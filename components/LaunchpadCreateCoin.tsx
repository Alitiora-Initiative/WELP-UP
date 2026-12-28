'use client';

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ArrowRight, ArrowUpRight, CheckCircle2, FileImage, LockKeyhole, UploadCloud } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import './launchpad-studio.css';
import { isValidFirstBuyAmount } from '@/lib/launchpad/first-buy-amount';
import { metadataErrorMessage } from '@/lib/launchpad/metadata-error';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import {
  discardWelpLaunchConfigDraft,
  discardWelpLaunchPoolDraft,
  prepareWelpLaunchConfig,
  prepareWelpLaunchPool,
  submitWelpLaunchConfig,
  submitWelpLaunchPool,
  type WelpConfigDraft,
  type WelpConfigReceipt,
  type WelpPoolDraft,
  type WelpPoolReceipt,
  type WelpFirstBuyPreview,
} from '@/lib/launchpad/browser-transactions';
import { createMeteoraWalletSession, getMeteoraWalletSignCapability } from '@/lib/meteora-wallet';
import { ACTIVE_CLUSTER, MAINNET_CREATOR_LAUNCHES_ENABLED } from '@/src/config/launchpad';
import type { SolanaTransactionCostQuote } from '@/lib/launchpad/transaction-cost-quote';
import { METAPLEX_TOKEN_METADATA_CREATE_FEE_LAMPORTS } from '@/lib/launchpad/protocol-fees';
import { WELP_CURVE_TARGETS, type WelpAntiSniperDecayMode, type WelpAntiSniperDurationSeconds } from '@/lib/launchpad/meteora-config';

type UploadResult = { state: string; imageUri: string; metadataUri: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

const CREATOR_LAUNCH_DRAFT_KEY = 'welpup:creator-launch-draft:v2';

function creatorLaunchDraftStorageKey(walletAddress: string): string {
  return CREATOR_LAUNCH_DRAFT_KEY + ':' + ACTIVE_CLUSTER + ':' + walletAddress;
}

type CreatorLaunchFormDraft = {
  version: 2;
  walletAddress: string;
  cluster: 'devnet' | 'mainnet-beta';
  name: string;
  symbol: string;
  description: string;
  twitter: string;
  telegram: string;
  website: string;
  tier: 'blitz' | 'titan';
  tokenSupply: string;
  tokenDecimals: string;
  antiSniperDurationSeconds: string;
  antiSniperDecayMode: WelpAntiSniperDecayMode;
  endingFeePreset: string;
  customEndingFeePercent: string;
  firstBuySol: string;
  pinned: UploadResult | null;
};

function LiveCostBreakdown({ quote, title }: { quote: SolanaTransactionCostQuote; title: string }) {
  const netLabel = quote.netWalletDebitLamports < 0 ? 'Simulated net wallet credit' : 'Simulated net wallet debit';
  return (
    <div className="wl-first-buy-quote" role="status">
      <strong>{title} · {quote.network === 'mainnet-beta' ? 'Solana Mainnet' : 'Solana Devnet'}</strong>
      <span>Network fee: {quote.transactionFeeSol} SOL</span>
      <span>Account rent deposited: {quote.permanentAccountRentSol} SOL</span>
      {quote.permanentAccounts.map((account) => (
        <span key={account.address}>{account.label}: {account.rentSol} SOL · {account.dataSizeBytes} bytes</span>
      ))}
      {quote.temporaryRentLamports > 0 ? <span>Temporary account rent (returned in this transaction): {quote.temporaryRentSol} SOL</span> : null}
      {quote.additionalCharges.map((charge) => <span key={charge.label}>{charge.label}: {charge.sol} SOL</span>)}
      {quote.accountRefunds.map((refund) => <span key={refund.label}>{refund.label}: {refund.sol} SOL returned</span>)}
      <span>{netLabel}: {Math.abs(quote.netWalletDebitLamports / 1_000_000_000).toFixed(9)} SOL</span>
      <span>Wallet balance at quote: {quote.payerBalanceSol} SOL</span>
      <span>Minimum funding needed to execute: {quote.minimumWalletBalanceForExecutionSol} SOL</span>
      <span>Additional funding required: {quote.fundingGapSol} SOL</span>
      <small>Live account sizes, current rent minima and exact message fee from simulation at slot {quote.simulationSlot}. No wallet signature has been requested yet; the transaction quote expires with its blockhash.</small>
    </div>
  );
}

export function LaunchpadCreateCoin() {
  const fileInput = useRef<HTMLInputElement>(null);
  const connected = useConnectedWallet(client);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [website, setWebsite] = useState('');
  const [tier, setTier] = useState<'blitz' | 'titan'>('blitz');
  const [tokenSupply, setTokenSupply] = useState('1000000000');
  const [tokenDecimals, setTokenDecimals] = useState('6');
  const [antiSniperDurationSeconds, setAntiSniperDurationSeconds] = useState('180');
  const [antiSniperDecayMode, setAntiSniperDecayMode] = useState<WelpAntiSniperDecayMode>('exponential');
  const [endingFeePreset, setEndingFeePreset] = useState('1');
  const [customEndingFeePercent, setCustomEndingFeePercent] = useState('5');
  const [firstBuySol, setFirstBuySol] = useState('0.005');
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [pinned, setPinned] = useState<UploadResult | null>(null);
  const [configReceipt, setConfigReceipt] = useState<WelpConfigReceipt | null>(null);
  const [configDraft, setConfigDraft] = useState<WelpConfigDraft | null>(null);
  const [reusedConfigAddress, setReusedConfigAddress] = useState('');
  const [poolDraft, setPoolDraft] = useState<WelpPoolDraft | null>(null);
  const [poolReceipt, setPoolReceipt] = useState<WelpPoolReceipt | null>(null);
  const [launching, setLaunching] = useState(false);
  const [launchStage, setLaunchStage] = useState('');
  const [launchError, setLaunchError] = useState('');
  const [firstBuyPreview, setFirstBuyPreview] = useState<WelpFirstBuyPreview | null>(null);
  const [previewingBuy, setPreviewingBuy] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftRestoredWallet, setDraftRestoredWallet] = useState('');
  const [draftWasRestored, setDraftWasRestored] = useState(false);
  const [draftSaveError, setDraftSaveError] = useState(false);
  const firstBuyNumber = Number(firstBuySol);
  const activeConfigAddress = configReceipt?.configAddress ?? reusedConfigAddress;
  const connectedAddress = connected?.account.address ?? '';
  const draftStorageKey = connectedAddress ? creatorLaunchDraftStorageKey(connectedAddress) : '';
  const draftReady = Boolean(connectedAddress)
    && draftRestored
    && draftRestoredWallet === connectedAddress;
  const lastConnectedAddress = useRef(connectedAddress);

  // Restore only the draft owned by the currently connected public wallet.
  // The storage key is wallet- and network-scoped; no previous wallet's form
  // state is rendered while another address is being restored.
  // Expiring quotes, mint keypairs and prepared transactions are never stored.
  useEffect(() => {
    if (!connectedAddress) return;
    const restoreTimer = window.setTimeout(() => {
      let saved: Partial<CreatorLaunchFormDraft> | null = null;
      try {
        const raw = window.localStorage.getItem(creatorLaunchDraftStorageKey(connectedAddress));
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<CreatorLaunchFormDraft>;
          if (
            parsed.version === 2
            && parsed.walletAddress === connectedAddress
            && parsed.cluster === ACTIVE_CLUSTER
          ) saved = parsed;
        }
      } catch {
        // Storage failures do not expose another wallet's draft or block the form.
      }

      setName(typeof saved?.name === 'string' ? saved.name : '');
      setSymbol(typeof saved?.symbol === 'string' ? saved.symbol : '');
      setDescription(typeof saved?.description === 'string' ? saved.description : '');
      setTwitter(typeof saved?.twitter === 'string' ? saved.twitter : '');
      setTelegram(typeof saved?.telegram === 'string' ? saved.telegram : '');
      setWebsite(typeof saved?.website === 'string' ? saved.website : '');
      setTier(saved?.tier === 'titan' ? 'titan' : 'blitz');
      setTokenSupply(typeof saved?.tokenSupply === 'string' ? saved.tokenSupply : '1000000000');
      setTokenDecimals(['6', '7', '8', '9'].includes(saved?.tokenDecimals ?? '') ? saved!.tokenDecimals! : '6');
      setAntiSniperDurationSeconds(['60', '120', '180', '240', '300'].includes(saved?.antiSniperDurationSeconds ?? '') ? saved!.antiSniperDurationSeconds! : '180');
      setAntiSniperDecayMode(saved?.antiSniperDecayMode === 'linear' ? 'linear' : 'exponential');
      setEndingFeePreset(['1', '1.5', '2', 'custom'].includes(saved?.endingFeePreset ?? '') ? saved!.endingFeePreset! : '1');
      setCustomEndingFeePercent(typeof saved?.customEndingFeePercent === 'string' ? saved.customEndingFeePercent : '5');
      setFirstBuySol(typeof saved?.firstBuySol === 'string' ? saved.firstBuySol : '0.005');
      const validPinned = saved?.pinned
        && typeof saved.pinned.imageUri === 'string'
        && typeof saved.pinned.metadataUri === 'string'
        ? saved.pinned as UploadResult
        : null;
      setPinned(validPinned);
      setFile(null);
      setPreview('');
      setDraftWasRestored(Boolean(saved));
      setDraftSaveError(false);
      setDraftRestoredWallet(connectedAddress);
      setDraftRestored(true);
    }, 0);
    return () => window.clearTimeout(restoreTimer);
  }, [connectedAddress]);

  useEffect(() => {
    if (!draftReady || !connectedAddress || !draftStorageKey || poolReceipt) return;
    try {
      const draft: CreatorLaunchFormDraft = {
        version: 2,
        walletAddress: connectedAddress,
        cluster: ACTIVE_CLUSTER,
        name,
        symbol,
        description,
        twitter,
        telegram,
        website,
        tier,
        tokenSupply,
        tokenDecimals,
        antiSniperDurationSeconds,
        antiSniperDecayMode,
        endingFeePreset,
        customEndingFeePercent,
        firstBuySol,
        pinned,
      };
      window.localStorage.setItem(draftStorageKey, JSON.stringify(draft));
      window.setTimeout(() => setDraftSaveError(false), 0);
    } catch {
      window.setTimeout(() => setDraftSaveError(true), 0);
    }
  }, [
    draftReady,
    draftStorageKey,
    connectedAddress,
    draftRestoredWallet,
    poolReceipt,
    name,
    symbol,
    description,
    twitter,
    telegram,
    website,
    tier,
    tokenSupply,
    tokenDecimals,
    antiSniperDurationSeconds,
    antiSniperDecayMode,
    endingFeePreset,
    customEndingFeePercent,
    firstBuySol,
    pinned,
  ]);

  const connectedSession = connected
    ? createMeteoraWalletSession(
      connected.wallet,
      connected.account,
      ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet',
    )
    : null;
  const signingCapability = connectedSession
    ? getMeteoraWalletSignCapability(
      connectedSession.wallet,
      connectedSession.account,
      connectedSession.chain,
    )
    : null;

  // A quote belongs to the wallet that paid for it. Clear every prepared
  // launch draft if the user changes or disconnects the signing account.
  useEffect(() => {
    if (lastConnectedAddress.current === connectedAddress) return;
    lastConnectedAddress.current = connectedAddress;
    if (configDraft) discardWelpLaunchConfigDraft(configDraft);
    if (poolDraft) discardWelpLaunchPoolDraft(poolDraft);
    setConfigDraft(null);
    setPoolDraft(null);
    setFirstBuyPreview(null);
    setConfigReceipt(null);
    setReusedConfigAddress('');
    setPoolReceipt(null);
    setLaunchError('');
    setPreviewError('');
  }, [connectedAddress, configDraft, poolDraft]);

  function clearPoolLaunchState() {
    if (poolDraft) discardWelpLaunchPoolDraft(poolDraft);
    setPoolDraft(null);
    setPoolReceipt(null);
    setFirstBuyPreview(null);
    setPreviewError('');
  }

  function clearLaunchState() {
    if (configDraft) discardWelpLaunchConfigDraft(configDraft);
    setConfigDraft(null);
    clearPoolLaunchState();
    setConfigReceipt(null);
    setReusedConfigAddress('');
    setLaunchError('');
  }

  function launchInput() {
    const supply = Number(tokenSupply);
    if (!Number.isSafeInteger(supply) || supply < 1 || supply > 1_000_000_000) {
      throw new Error('Enter a whole-token supply from 1 to 1,000,000,000.');
    }
    const endingFeePercent = endingFeePreset === 'custom' ? Number(customEndingFeePercent) : Number(endingFeePreset);
    if (!Number.isFinite(endingFeePercent) || endingFeePercent < 1 || endingFeePercent > WELP_CURVE_TARGETS.antiSniperMaxEndingFeeBps / 100) {
      throw new Error('Choose an anti-sniper ending fee from 1% to 5%.');
    }
    const endingFeeBps = Math.round(endingFeePercent * 100);
    if (endingFeeBps < 100 || endingFeeBps > WELP_CURVE_TARGETS.antiSniperMaxEndingFeeBps) {
      throw new Error('The anti-sniper ending fee must be between 100 and 500 basis points.');
    }
    return {
      tier,
      totalTokenSupply: supply,
      tokenDecimals: Number(tokenDecimals) as 6 | 7 | 8 | 9,
      antiSniper: {
        durationSeconds: Number(antiSniperDurationSeconds) as WelpAntiSniperDurationSeconds,
        decayMode: antiSniperDecayMode,
        endingFeeBps,
      },
    };
  }

  // Preparing quotes is read/simulation work and must remain available even
  // when a connected wallet cannot sign. Signing is checked only at approval.
  function walletSession() {
    if (!connectedSession || !connected) {
      throw new Error('Connect a Solana Mainnet wallet before preparing your creator-owned PoolConfig or DBC pool.');
    }
    return connectedSession;
  }

  function requireWalletApproval() {
    if (!signingCapability?.supported) {
      throw new Error(
        'The live quote can be prepared, but this wallet cannot approve a WELP launch transaction. '
        + (signingCapability?.reason ?? 'WELP could not verify its Solana signing capability.')
        + ' No transaction was signed or sent. Reconnect using a Solana wallet that supports legacy signTransaction or signAndSendTransaction, preferably in its in-app browser.',
      );
    }
  }

  async function initializeLaunchConfig() {
    setLaunchError('');
    setLaunching(true);
    try {
      const input = launchInput();
      setLaunchStage('Checking existing configs and preparing the exact creator PoolConfig…');
      if (configDraft) discardWelpLaunchConfigDraft(configDraft);
      const draft = await prepareWelpLaunchConfig(walletSession(), input);
      if (draft.reusedExisting) {
        setReusedConfigAddress(draft.configAddress);
        setConfigDraft(null);
      } else {
        setReusedConfigAddress('');
        setConfigDraft(draft);
      }
      setLaunchStage('');
    } catch (caught) {
      setLaunchError(caught instanceof Error ? caught.message : 'The Meteora PoolConfig could not be prepared.');
    } finally {
      setLaunching(false);
      setLaunchStage('');
    }
  }

  async function approveLaunchConfig() {
    if (!configDraft) {
      setLaunchError('Prepare a live PoolConfig cost quote before opening the wallet.');
      return;
    }
    setLaunchError('');
    setLaunching(true);
    try {
      requireWalletApproval();
      setLaunchStage('Requesting wallet approval for the quoted PoolConfig setup…');
      const receipt = await submitWelpLaunchConfig(walletSession(), configDraft);
      setConfigReceipt(receipt);
      setReusedConfigAddress('');
      setConfigDraft(null);
      clearPoolLaunchState();
      setLaunchStage('');
    } catch (caught) {
      setLaunchError(caught instanceof Error ? caught.message : 'The creator PoolConfig was not confirmed.');
    } finally {
      setLaunching(false);
      setLaunchStage('');
    }
  }


  async function previewInitialBuy() {
    setPreviewError('');
    setFirstBuyPreview(null);
    setPreviewingBuy(true);
    try {
      if (!pinned?.metadataUri) throw new Error('Pin the token metadata before preparing the launch transaction.');
      if (!activeConfigAddress) throw new Error('Find or create and verify the creator-owned PoolConfig first.');
      if (!isValidFirstBuyAmount(firstBuySol)) {
        throw new Error('Enter a positive initial buy amount with no more than nine decimal places.');
      }
      if (poolDraft) discardWelpLaunchPoolDraft(poolDraft);
      const input = launchInput();
      const draft = await prepareWelpLaunchPool(walletSession(), {
        ...input,
        configAddress: activeConfigAddress,
        firstBuySol: firstBuySol.trim(),
        name,
        symbol,
        metadataUri: pinned.metadataUri,
      });
      setPoolDraft(draft);
      setFirstBuyPreview(draft.firstBuyPreview);
    } catch (caught) {
      setPreviewError(caught instanceof Error ? caught.message : 'The first-buy and live transaction-cost quote could not be prepared.');
    } finally {
      setPreviewingBuy(false);
    }
  }

  async function createCoinPool() {
    setLaunchError('');
    setLaunching(true);
    try {
      if (!pinned?.metadataUri) throw new Error('Pin the token metadata before creating its DBC pool.');
      if (!activeConfigAddress) throw new Error('Find or create and verify this creator-funded PoolConfig first.');
      if (!poolDraft || poolDraft.configAddress !== activeConfigAddress
        || poolDraft.firstBuyPreview.firstBuySol !== firstBuySol.trim()) {
        throw new Error('Prepare a fresh pool and first-buy cost quote before launch.');
      }
      if (poolDraft.costQuote.fundingGapLamports > 0) {
        throw new Error('The live pool quote shows a funding gap of ' + poolDraft.costQuote.fundingGapSol + ' SOL. Add funds, then prepare a fresh quote. No wallet request was opened.');
      }
      requireWalletApproval();
      setLaunchStage('Requesting wallet approval for the quoted atomic launch transaction…');
      const receipt = await submitWelpLaunchPool(walletSession(), poolDraft, (stage) => setLaunchStage(stage));
      setPoolReceipt(receipt);
      if (connectedAddress) {
        window.localStorage.removeItem(creatorLaunchDraftStorageKey(connectedAddress));
      }
      setPoolDraft(null);
      setLaunchStage('');
    } catch (caught) {
      setLaunchError(caught instanceof Error ? caught.message : 'The DBC pool could not be created.');
    } finally {
      setLaunching(false);
      setLaunchStage('');
    }
  }


  function chooseFile(selected: File | null) {
    setError('');
    setPinned(null);
    clearLaunchState();
    setFile(null);
    setPreview('');
    if (!selected) return;
    if (selected.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.');
      return;
    }
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(selected.type)) {
      setError('Choose a PNG, JPG, WEBP or GIF image.');
      return;
    }
    setFile(selected);
    setPreview(URL.createObjectURL(selected));
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function pinMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uploading) return;
    setError('');
    setPinned(null);
    clearPoolLaunchState();

    const missing: string[] = [];
    if (!file) missing.push('token logo');
    if (!name.trim()) missing.push('token name');
    if (!symbol.trim()) missing.push('ticker');
    if (!description.trim()) missing.push('description');
    if (missing.length) {
      setError('Complete these required fields before continuing: ' + missing.join(', ') + '.');
      return;
    }
    const selectedFile = file;
    if (!selectedFile) return;
    if (name.trim().length > 32 || symbol.trim().length > 10 || description.trim().length > 500) {
      setError('Check the field limits: name 32 characters, ticker 10 characters and description 500 characters.');
      return;
    }
    for (const [label, value] of [['X / Twitter', twitter], ['Telegram', telegram], ['Website', website]] as const) {
      if (!value.trim()) continue;
      try {
        const parsed = new URL(value.trim());
        if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('Invalid protocol');
      } catch {
        setError(label + ' must be a complete http:// or https:// URL, or left blank.');
        return;
      }
    }
    setUploading(true);
    try {
      const details = {
        name: name.trim(),
        symbol: symbol.trim().toUpperCase(),
        description: description.trim(),
        twitter: twitter.trim(),
        telegram: telegram.trim(),
        website: website.trim(),
      };
      setUploadStage('Requesting a restricted Pinata upload URL…');
      const headerBytes = new Uint8Array(await selectedFile.slice(0, 16).arrayBuffer());
      const imageHeaderHex = Array.from(headerBytes, (value) => value.toString(16).padStart(2, '0')).join('');
      const authorizeResponse = await fetch('/api/upload-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sign-image',
          ...details,
          imageSize: selectedFile.size,
          imageMimeType: selectedFile.type,
          imageHeaderHex,
        }),
      });
      const authorization = await authorizeResponse.json().catch(() => null) as unknown;
      const authorizationRecord = asRecord(authorization);
      const uploadUrl = typeof authorizationRecord?.uploadUrl === 'string'
        ? authorizationRecord.uploadUrl
        : '';
      if (!authorizeResponse.ok || !uploadUrl) {
        throw new Error(metadataErrorMessage(
          authorizationRecord,
          'Pinata did not authorize the image upload (HTTP ' + authorizeResponse.status + ').',
        ));
      }

      setUploadStage('Uploading image directly to Pinata…');
      const imageForm = new FormData();
      imageForm.set('network', 'public');
      // The filename is already fixed in the signed URL; send only the file payload.
      const fileExtension = selectedFile.type === 'image/jpeg' ? 'jpg' : selectedFile.type.split('/')[1];
      imageForm.append('file', selectedFile, 'welpup-token-image.' + fileExtension);
      const imageResponse = await fetch(uploadUrl, {
        method: 'POST',
        body: imageForm,
      });
      const imagePayload = await imageResponse.json().catch(() => null) as unknown;
      const imageRecord = asRecord(imagePayload);
      const imageData = asRecord(imageRecord?.data);
      const imageCid = typeof imageData?.cid === 'string' ? imageData.cid : '';
      if (!imageResponse.ok || !imageCid) {
        throw new Error(metadataErrorMessage(
          imageRecord,
          'Pinata image upload failed (HTTP ' + imageResponse.status + ').',
        ));
      }

      setUploadStage('Pinning Metaplex metadata JSON…');
      const completeResponse = await fetch('/api/upload-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete',
          ...details,
          imageCid,
          imageMimeType: selectedFile.type,
        }),
      });
      const result = await completeResponse.json().catch(() => null) as unknown;
      const resultRecord = asRecord(result);
      const imageUri = typeof resultRecord?.imageUri === 'string' ? resultRecord.imageUri : '';
      const metadataUri = typeof resultRecord?.metadataUri === 'string' ? resultRecord.metadataUri : '';
      if (!completeResponse.ok || !metadataUri || !imageUri) {
        throw new Error(metadataErrorMessage(
          resultRecord,
          'Metaplex metadata JSON could not be pinned (HTTP ' + completeResponse.status + ').',
        ));
      }
      setPinned({
        state: typeof resultRecord?.state === 'string' ? resultRecord.state : 'pinned',
        imageUri,
        metadataUri,
      });
    } catch (caught) {
      setError(metadataErrorMessage(
        caught,
        'Metadata upload failed. Please retry; if it continues, check the upload service configuration.',
      ));
    } finally {
      setUploading(false);
      setUploadStage('');
    }
  }

  return (
    <main className="wl-studio-page">
      <div className="wl-studio-head">
        <div><div className="wl-studio-eyebrow">WELP UP / CREATOR STUDIO</div><h1>Launch your <span>next coin.</span></h1><p>Choose a launch profile, publish your token metadata, then review the live Solana cost quote. Your wallet approves the creator config and the atomic pool + first buy separately.</p></div>
        <div className="wl-studio-head-actions">
          <Link href="#launch-configuration" className="wl-launch-token-cta">Launch a token <ArrowUpRight size={16} /></Link>
          <Link href="/" className="wl-studio-back">View live pools <ArrowUpRight size={14} /></Link>
        </div>
      </div>
      {!connectedAddress ? (
        <p className="wl-studio-muted" role="status">Connect your Solana wallet to save and resume launch settings in a wallet-scoped browser draft. Your draft stays on this device and is not uploaded as a public token record.</p>
      ) : !draftReady ? (
        <p className="wl-studio-muted" role="status">Loading the launch draft for {connectedAddress.slice(0, 5)}…{connectedAddress.slice(-5)}. Other wallet drafts are not shown.</p>
      ) : (
        <p className="wl-studio-muted" role="status">
          {draftSaveError
            ? 'This browser could not save the local draft. Keep this page open and check browser storage permissions.'
            : draftWasRestored && pinned
              ? 'Your draft for this wallet was restored, including its already-pinned public logo and metadata. Live quotes must be prepared again before approval.'
              : draftWasRestored
                ? 'Your launch settings were restored for this wallet. The selected logo file itself is not stored; select it again before pinning metadata. Live quotes must be prepared again.'
                : 'Launch settings are being saved locally for this connected wallet. Reconnect the same wallet in this browser to resume. A logo file is not saved until its public IPFS metadata has been pinned.'}
        </p>
      )}

      {draftReady ? <div className="wl-studio-grid">
        <form className="wl-studio-form" onSubmit={pinMetadata} noValidate>
          <section className="wl-studio-panel" id="launch-configuration">
            <div className="wl-studio-panel-head"><div><span>01 / LAUNCH CONFIGURATION</span><h2>Choose your launch config</h2></div><LockKeyhole size={18} /></div>
            <div className="wl-studio-fields">
              <div className="wl-tier-picker" role="group" aria-label="Choose immutable launch configuration">
                <button
                  type="button"
                  className={'wl-tier-option wl-tier-option--blitz' + (tier === 'blitz' ? ' is-selected' : '')}
                  aria-pressed={tier === 'blitz'}
                  onClick={() => { if (tier !== 'blitz') { setTier('blitz'); clearLaunchState(); } }}
                >
                  <span className="wl-tier-config">CONFIG 1 · FAST GRADUATION</span>
                  <span className="wl-tier-avatar" aria-hidden="true">😎</span>
                  <span className="wl-tier-copy">
                    <strong>BLITZ</strong>
                    <small className="wl-tier-fdv">18 → 35 <b>SOL</b> FDV</small>
                    <small className="wl-tier-detail">Creator-selected supply · 6–9 decimals · 1–5 min anti-sniper</small>
                  </span>
                  <span className="wl-tier-arrow" aria-hidden="true"><ArrowRight size={25} strokeWidth={3} /></span>
                </button>
                <button
                  type="button"
                  className={'wl-tier-option wl-tier-option--titan' + (tier === 'titan' ? ' is-selected' : '')}
                  aria-pressed={tier === 'titan'}
                  onClick={() => { if (tier !== 'titan') { setTier('titan'); setTokenSupply('1000000000'); clearLaunchState(); } }}
                >
                  <span className="wl-tier-config">CONFIG 2 · HIGHER TARGET</span>
                  <span className="wl-tier-avatar" aria-hidden="true">😎</span>
                  <span className="wl-tier-copy">
                    <strong>TITAN</strong>
                    <small className="wl-tier-fdv">28 → 85 <b>SOL</b> FDV</small>
                    <small className="wl-tier-detail">Fixed 1,000,000,000 supply · 6–9 decimals</small>
                  </span>
                  <span className="wl-tier-arrow" aria-hidden="true"><ArrowRight size={25} strokeWidth={3} /></span>
                </button>
              </div>
              <label><span>Base-token decimals</span><select value={tokenDecimals} onChange={(event) => { setTokenDecimals(event.target.value); clearLaunchState(); }}><option value="6">6 decimals</option><option value="7">7 decimals</option><option value="8">8 decimals</option><option value="9">9 decimals</option></select></label>
              <label className="is-wide"><span>Whole-token supply</span><input type="number" inputMode="numeric" min="1" max="1000000000" step="1" value={tokenSupply} disabled={tier === 'titan'} onChange={(event) => { setTokenSupply(event.target.value); clearLaunchState(); }} /><small>{tier === 'titan' ? 'Titan always uses exactly 1,000,000,000 tokens.' : 'Blitz accepts a positive whole-token supply up to 1,000,000,000.'}</small></label>
              <label><span>Anti-sniper duration</span><select value={antiSniperDurationSeconds} onChange={(event) => { setAntiSniperDurationSeconds(event.target.value); clearLaunchState(); }}><option value="60">1 minute</option><option value="120">2 minutes</option><option value="180">3 minutes</option><option value="240">4 minutes</option><option value="300">5 minutes</option></select><small>Fee decay uses real elapsed time, not trading volume.</small></label>
              <label><span>Fee decay method</span><select value={antiSniperDecayMode} onChange={(event) => { setAntiSniperDecayMode(event.target.value as WelpAntiSniperDecayMode); clearLaunchState(); }}><option value="exponential">Exponential</option><option value="linear">Linear</option></select><small>Choose how the fee falls from 99% to your ending fee.</small></label>
              <label><span>Ending anti-sniper fee</span><select value={endingFeePreset} onChange={(event) => { setEndingFeePreset(event.target.value); clearLaunchState(); }}><option value="1">1%</option><option value="1.5">1.5%</option><option value="2">2%</option><option value="custom">Custom (up to 5%)</option></select></label>
              {endingFeePreset === 'custom' ? <label><span>Custom ending fee (%)</span><input type="number" inputMode="decimal" min="1" max={WELP_CURVE_TARGETS.antiSniperMaxEndingFeeBps / 100} step="0.01" value={customEndingFeePercent} onChange={(event) => { setCustomEndingFeePercent(event.target.value); clearLaunchState(); }} /><small>Maximum custom ending fee: 5%.</small></label> : null}
            </div>
            <div className="wl-cost-summary">
              <div><span>Anti-sniper starting DBC fee</span><b>99%</b></div>
              <div><span>Anti-sniper ending DBC fee</span><b>{endingFeePreset === 'custom' ? customEndingFeePercent + '%' : endingFeePreset + '%'}</b></div>
              <div><span>Fee decay</span><b>{antiSniperDecayMode === 'linear' ? 'Linear' : 'Exponential'}</b></div>
              <div><span>Anti-sniper duration</span><b>{Number(antiSniperDurationSeconds) / 60} minutes</b></div>
              <div><span>Initial FDV target</span><b>{tier === 'blitz' ? '18 SOL' : '28 SOL'}</b></div>
              <div><span>Migration FDV target</span><b>{tier === 'blitz' ? '35 SOL' : '85 SOL'}</b></div>
              <div><span>Quote reserve to graduate</span><b>{tier === 'blitz' ? '14.617236932 SOL' : '30.995538807 SOL'}</b></div>
              <div><span>SDK migration supply share</span><b>{tier === 'blitz' ? '41.7635%' : '36.4653%'}</b></div>
              <div><span>Curve-sale supply share</span><b>{tier === 'blitz' ? '58.2365%' : '63.5347%'}</b></div>
              <div><span>WELP partner shared-config setup</span><b>Platform-funded · not charged to creators</b></div>
              <p>Choose the profile first. Before preparing a new setup, WELP checks for existing creator-owned WELP PoolConfigs belonging to the connected wallet. A creator-specific immutable PoolConfig records the creator as payer and leftover receiver, while the configured WELP wallet remains the partner fee claimer. WELP’s partner-owned admin PoolConfigs are not universal creator configs and cannot be reused by an unrelated creator wallet. A creator may reuse an existing config only when the same creator owns it and every immutable field, including supply, decimals and anti-sniper schedule, matches the new launch exactly. The setup quote simulates the exact SDK transaction and shows each funded account&apos;s current rent and network fee. Creator-owned configs are separate from WELP&apos;s partner configs. WELP&apos;s paid Blitz and Titan setup costs are platform expenses, not creator charges. A successful partner setup does not prove a creator wallet has completed its own launch. Meteora DBC supports 6–9 base decimals, and the SDK/on-chain validation checks the selected supply.</p>
            </div>
          </section>

          <section className="wl-studio-panel">
            <div className="wl-studio-panel-head"><div><span>02 / TOKEN IDENTITY</span><h2>Tell the story</h2></div><FileImage size={18} /></div>
            <button
              type="button"
              className={'wl-upload-zone' + (dragging ? ' is-dragging' : '')}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInput.current?.click()}
              aria-label="Choose a token logo"
              aria-describedby="wl-logo-help"
            >
              {preview ? <Image src={preview} alt="Token logo preview" width={56} height={56} unoptimized /> : <UploadCloud size={27} />}
              <strong>{file ? file.name : pinned ? 'Token logo already pinned to IPFS' : 'Choose a token logo'}</strong>
              <span id="wl-logo-help">PNG, JPG, WEBP or GIF · Maximum 5 MB</span>
            </button>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
            <div className="wl-studio-fields">
              <label><span>Token name</span><input value={name} onChange={(event) => { setName(event.target.value); setPinned(null); clearPoolLaunchState(); }} maxLength={32} required placeholder="Your coin name" /></label>
              <label><span>Ticker (up to 10 characters)</span><input value={symbol} onChange={(event) => { setSymbol(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)); setPinned(null); clearPoolLaunchState(); }} maxLength={10} required placeholder="TICKER" /></label>
              <label className="is-wide"><span>Description (up to 500 characters)</span><textarea value={description} onChange={(event) => { setDescription(event.target.value); setPinned(null); clearPoolLaunchState(); }} maxLength={500} required rows={4} placeholder="A little internet chaos, a questionable amount of confidence, and absolutely no shortage of memes. No magic promises — just main-character energy. DYOR, have fun, and please don't mortgage the goat." /></label>
            </div>
          </section>

          <section className="wl-studio-panel">
            <div className="wl-studio-panel-head"><div><span>03 / COMMUNITY</span><h2>Social links</h2></div><ArrowUpRight size={18} /></div>
            <div className="wl-studio-fields">
              <label><span>X / Twitter</span><input value={twitter} onChange={(event) => { setTwitter(event.target.value); setPinned(null); clearPoolLaunchState(); }} type="url" placeholder="https://x.com/..." /></label>
              <label><span>Telegram</span><input value={telegram} onChange={(event) => { setTelegram(event.target.value); setPinned(null); clearPoolLaunchState(); }} type="url" placeholder="https://t.me/..." /></label>
              <label className="is-wide"><span>Website</span><input value={website} onChange={(event) => { setWebsite(event.target.value); setPinned(null); clearPoolLaunchState(); }} type="url" placeholder="https://..." /></label>
            </div>
          </section>

          


          {error ? <div className="wl-studio-error" role="alert">{error}</div> : null}
          <button className="wl-pin-button wl-continue-launch-button" type="submit" disabled={uploading} aria-describedby="wl-continue-help">
            {uploading ? (uploadStage || 'Uploading…') : 'Save details & continue to launch'} <ArrowUpRight size={16} />
          </button>
          <small id="wl-continue-help" className="wl-continue-help">Required: logo, token name, ticker and description. Social links are optional. Clicking saves metadata only; it does not send a blockchain transaction.</small>
          {pinned ? (
            <section className="wl-studio-panel wl-studio-launch-panel" id="wl-launch-review">
              <div className="wl-studio-panel-head"><div><span>05 / ON-CHAIN LAUNCH · {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'SOLANA MAINNET'}</span><h2>Launch your Meteora coin</h2></div><LockKeyhole size={18} /></div>
              <section className="wl-launch-review" aria-labelledby="wl-launch-review-title">
                <div className="wl-studio-panel-head"><div><span>04 / FINAL REVIEW</span><h3 id="wl-launch-review-title">Review every setting and payment</h3></div><CheckCircle2 size={18} /></div>
                <label className="wl-first-buy-field">
                  <span>Initial buy amount (SOL)</span>
                  <input type="number" inputMode="decimal" min="0.000000001" step="0.000000001" aria-describedby="wl-first-buy-help" value={firstBuySol} disabled={launching || Boolean(poolReceipt)} onChange={(event) => { setFirstBuySol(event.target.value); clearPoolLaunchState(); setLaunchError(''); }} />
                  <small id="wl-first-buy-help">Choose how much SOL you want to spend buying your own token. This is market capital—not a platform fee or account rent—and it is bundled into the same transaction that creates the pool. The bundled first swap gets Meteora’s minimum-fee exception; later trades follow the selected anti-sniper schedule. Prepare the live quote to see the minimum token output, slippage, account rent, WELP’s 0.01 SOL launch fee, network fee and whether your wallet balance covers the transaction. Preparing a quote does not move funds; funds move only after you approve the launch in your wallet.</small>
                </label>
                <button className="wl-pin-button wl-preview-buy-button" type="button" disabled={previewingBuy || launching || !connected || !activeConfigAddress || !pinned?.metadataUri || !Number.isFinite(firstBuyNumber) || firstBuyNumber <= 0} onClick={() => void previewInitialBuy()}>
                  {previewingBuy ? 'Simulating pool and quoting all costs…' : 'Prepare pool + first-buy live cost quote'}
                </button>
                {firstBuyPreview ? (
                  <div className="wl-first-buy-quote" role="status">
                    <strong>First-buy quote ready</strong>
                    <span>Input: {firstBuyPreview.firstBuySol} SOL · {firstBuyPreview.firstBuyLamports} lamports</span>
                    <span>Minimum token output: {firstBuyPreview.minimumTokenAmount}</span>
                    <span>Maximum slippage: {(firstBuyPreview.slippageBps / 100).toFixed(2)}%</span>
                    <span>Fee treatment: Meteora minimum-fee first swap</span>
                    <small>Minimum-fee treatment applies only to this atomic pool-creation + first-buy transaction. Later trades follow the selected anti-sniper decay.</small>
                  </div>
                ) : null}
                {poolDraft ? <LiveCostBreakdown quote={poolDraft.costQuote} title="Pool creation + initial buy cost quote" /> : poolReceipt ? <LiveCostBreakdown quote={poolReceipt.costQuote} title="Confirmed pool creation + initial buy cost" /> : null}
                {previewError ? <div className="wl-studio-error" role="alert">{previewError}</div> : null}
                <table className="wl-launch-review-table">
                  <tbody>
                    <tr><th>Token</th><td>{name || 'Not entered'} ({symbol || '—'})</td></tr>
                    <tr><th>Description</th><td>{description || '—'}</td></tr>
                    <tr><th>Token image</th><td>{pinned?.imageUri || 'Not pinned'}</td></tr>
                    <tr><th>Metadata URI</th><td>{pinned?.metadataUri || 'Not pinned'}</td></tr>
                    <tr><th>X / Twitter</th><td>{twitter || '—'}</td></tr>
                    <tr><th>Telegram</th><td>{telegram || '—'}</td></tr>
                    <tr><th>Website</th><td>{website || '—'}</td></tr>
                    <tr><th>Metadata</th><td>{pinned?.metadataUri ? 'Pinned to public IPFS' : 'Not pinned'}</td></tr>
                    <tr><th>Launch tier</th><td>{tier === 'blitz' ? 'Blitz · 18 → 35 SOL FDV' : 'Titan · 28 → 85 SOL FDV'}</td></tr>
                    <tr><th>Whole-token supply</th><td>{Number(tokenSupply).toLocaleString('en-US')} {tier === 'titan' ? '(fixed)' : '(creator-selected)'}</td></tr>
                    <tr><th>Base-token decimals</th><td>{tokenDecimals} · SOL quote decimals: 9</td></tr>
                    <tr><th>Bonding curve / graduation</th><td>Meteora DBC → DAMM v2 · 1.00% migrated-pool fee tier</td></tr>
                    <tr><th>Graduation quote reserve</th><td>{tier === 'blitz' ? '14.617236932 SOL' : '30.995538807 SOL'}</td></tr>
                    <tr><th>Anti-sniper schedule</th><td>99% opening → {endingFeePreset === 'custom' ? customEndingFeePercent : endingFeePreset}% maximum ending · {Number(antiSniperDurationSeconds) / 60} min · {antiSniperDecayMode}</td></tr>
                    <tr><th>SDK-derived ending rate</th><td>{firstBuyPreview ? (firstBuyPreview.actualEndingFeeBps / 100).toFixed(2) + '% actual (must not exceed selected cap)' : 'Verified after config quote'}</td></tr>
                    <tr><th>Bundled first-swap fee</th><td>Minimum-fee exception enabled; no 99% opening fee on the creator’s atomic first buy</td></tr>
                    <tr><th>First-buy quote</th><td>{firstBuyPreview ? 'Minimum ' + firstBuyPreview.minimumTokenAmount + ' tokens at ' + (firstBuyPreview.slippageBps / 100).toFixed(2) + '% maximum slippage' : 'Refresh quote before launch'}</td></tr>
                    <tr><th>DBC trading-fee split</th><td>20% Meteora · 40% WELP partner · 40% creator</td></tr>
                    <tr><th>Post-migration LP target</th><td>50% partner-locked · 50% creator-locked (on-chain lock must be verified after migration)</td></tr>
                    <tr><th>Creator PoolConfig rent</th><td>{reusedConfigAddress ? '0.000000000 (existing config reused)' : configDraft?.costQuote?.permanentAccountRentSol ?? configReceipt?.costQuote?.permanentAccountRentSol ?? 'Live quote not prepared'} SOL</td></tr>
                    <tr><th>Creator config network fee</th><td>{reusedConfigAddress ? '0.000000000 (no config transaction)' : configDraft?.costQuote?.transactionFeeSol ?? configReceipt?.costQuote?.transactionFeeSol ?? 'Live quote not prepared'} SOL</td></tr>
                    <tr><th>Pool, mint, vault and metadata rent</th><td>{(poolDraft?.costQuote ?? poolReceipt?.costQuote) ? (poolDraft?.costQuote ?? poolReceipt!.costQuote).permanentAccountRentSol + ' SOL across ' + (poolDraft?.costQuote ?? poolReceipt!.costQuote).permanentAccounts.length + ' newly funded accounts' : 'Live quote not prepared'}</td></tr>
                    <tr><th>WELP pool-creation fee</th><td>0.010000 SOL · included once in the pool-creation transaction (0.009 WELP / 0.001 Meteora)</td></tr>
                    <tr><th>Metaplex Token Metadata creation fee</th><td>{(METAPLEX_TOKEN_METADATA_CREATE_FEE_LAMPORTS / 1_000_000_000).toFixed(6)} SOL · separate protocol fee for standard SPL token metadata; not WELP revenue</td></tr>
                    <tr><th>Initial buy capital</th><td>{firstBuySol || '—'} SOL · separate from rent and network fee</td></tr>
                    <tr><th>Pool-creation network fee</th><td>{(poolDraft?.costQuote ?? poolReceipt?.costQuote) ? (poolDraft?.costQuote ?? poolReceipt!.costQuote).transactionFeeSol + ' SOL · exact message fee' : 'Live quote not prepared'}</td></tr>
                    <tr><th>Simulated net pool-transaction debit</th><td>{(poolDraft?.costQuote ?? poolReceipt?.costQuote) ? (poolDraft?.costQuote ?? poolReceipt!.costQuote).netWalletDebitSol + ' SOL' : 'Live quote not prepared'}</td></tr>
                    <tr><th>Total across setup + launch</th><td>{(configReceipt || reusedConfigAddress) && (poolDraft || poolReceipt) ? (((configReceipt?.costQuote?.netWalletDebitLamports ?? configDraft?.costQuote?.netWalletDebitLamports ?? 0) + (poolDraft?.costQuote ?? poolReceipt!.costQuote).netWalletDebitLamports) / 1_000_000_000).toFixed(9) + ' SOL simulated net debit' : 'Prepare both live quotes to calculate'}</td></tr>
                  </tbody>
                </table>
                <p className="wl-launch-review-note">The 0.01 SOL WELP DBC pool-creation fee is charged once and split 0.009 SOL to the WELP partner claim balance and 0.001 SOL to Meteora. Standard SPL token metadata adds a separate 0.01 SOL Metaplex Token Metadata creation protocol fee; this is not WELP revenue, and metadata account rent is quoted separately. The live quote reconciles both protocol fees, all newly funded account rent, the exact transaction fee and the simulated wallet debit. Temporary wrapped-SOL account rent is shown separately because it is returned in the same transaction.</p>
              </section>
              {!connected ? <div className="wl-studio-lock"><div><strong>Connect your Solana wallet</strong><span>WELP never requests a seed phrase or private key.</span></div></div> : (
                <div className="wl-studio-lock">
                  <div>
                    <strong>Connected: {connected.account.address.slice(0, 5)}…{connected.account.address.slice(-5)}</strong>
                    <span>Connected network: {ACTIVE_CLUSTER === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet'}.</span>
                    <span>Launch signing: {signingCapability?.supported
                      ? (connected.wallet.name.toLowerCase().includes('trust')
                        ? 'Detected · Trust Wallet will receive the native approve-and-submit request.'
                        : signingCapability.method === 'sign' ? 'Detected · wallet signs, WELP verifies and submits.' : 'Detected · wallet signs and submits after approval.')
                      : 'Unavailable · ' + (signingCapability?.reason ?? 'Signing capability is still being checked. Use a compatible Solana wallet.')}</span>
                    {!connected
                      ? <span>Connect a Solana Mainnet wallet. You can also press Prepare to see this connection requirement.</span>
                      : !signingCapability?.supported
                        ? <span>Your wallet can prepare and inspect live quotes, but cannot approve a transaction. The approval button will explain the wallet requirement; no transaction will be sent.</span>
                        : <span>Wallet capability is detected, but the actual approval request must still complete. Review the fresh quote before approval.</span>}
                    {ACTIVE_CLUSTER === 'mainnet-beta' && !MAINNET_CREATOR_LAUNCHES_ENABLED
                      ? <span>Mainnet creator signing is currently locked. You can inspect quotes; no wallet request will be sent.</span>
                      : null}
                  </div>
                </div>
              )}
              {configDraft?.costQuote ? <LiveCostBreakdown quote={configDraft.costQuote} title="Creator PoolConfig setup cost quote" /> : configReceipt?.costQuote ? <LiveCostBreakdown quote={configReceipt.costQuote} title="Creator PoolConfig confirmed cost" /> : reusedConfigAddress ? <div className="wl-first-buy-quote" role="status"><strong>Existing creator-owned PoolConfig verified</strong><span>Config address: {reusedConfigAddress}</span><span>Creator config rent: 0 SOL · no setup transaction needed</span><small>WELP re-read this config from Solana and matched the creator wallet, fee claimer, Blitz/Titan profile, supply, decimals, fee schedule, first-swap exception and migration settings.</small></div> : null}
              {configReceipt ? (
                <div className="wl-pinned-result" role="status" aria-live="polite">
                  <CheckCircle2 size={18} />
                  <strong>Creator PoolConfig confirmed</strong>
                  <small>Config address</small><code>{configReceipt.configAddress}</code>
                  {configReceipt.explorerUrl ? <a href={configReceipt.explorerUrl} target="_blank" rel="noreferrer">View config transaction</a> : <small>Existing config reused; no new transaction was sent.</small>}
                </div>
              ) : null}
              {poolReceipt ? (
                <div className="wl-pinned-result" role="status" aria-live="polite">
                  <CheckCircle2 size={18} />
                  <strong>{poolReceipt.tier === 'blitz' ? 'Blitz' : 'Titan'} coin created and verified</strong>
                  <small>Token mint</small><code>{poolReceipt.mint}</code>
                  <small>DBC pool</small><code>{poolReceipt.pool}</code>
                  <small>Mint and freeze authorities verified revoked.</small>
                  <small>Atomic initial buy: {poolReceipt.firstBuySol} SOL.</small>
                  <a href={poolReceipt.explorerUrl} target="_blank" rel="noreferrer">View pool transaction</a>
                  <Link href={'/token/' + poolReceipt.mint}>Open token page <ArrowUpRight size={13} /></Link>
                </div>
              ) : (
                <>
                  {!configReceipt && !reusedConfigAddress && !configDraft ? (
                    <button className="wl-pin-button" type="button" disabled={launching} onClick={() => void initializeLaunchConfig()}>
                      {launching ? (launchStage || 'Preparing live quote…') : '1. Prepare creator PoolConfig + live cost quote'} <LockKeyhole size={15} />
                    </button>
                  ) : null}
                  {!configReceipt && configDraft ? (
                    <button className="wl-pin-button" type="button" disabled={launching || (ACTIVE_CLUSTER === 'mainnet-beta' && !MAINNET_CREATOR_LAUNCHES_ENABLED)} onClick={() => void approveLaunchConfig()}>
                      {launching ? (launchStage || 'Waiting for wallet…') : '1. Approve PoolConfig setup (' + (configDraft.costQuote?.netWalletDebitSol ?? '—') + ' SOL)'} <LockKeyhole size={15} />
                    </button>
                  ) : null}
                  {(configReceipt || reusedConfigAddress) && poolDraft ? (
                    <button className="wl-pin-button" type="button" disabled={launching || !connected || (ACTIVE_CLUSTER === 'mainnet-beta' && !MAINNET_CREATOR_LAUNCHES_ENABLED) || poolDraft.costQuote.fundingGapLamports > 0} onClick={() => void createCoinPool()}>
                      {launching ? (launchStage || 'Waiting for wallet…') : poolDraft.costQuote.fundingGapLamports > 0 ? 'Add ' + poolDraft.costQuote.fundingGapSol + ' SOL, then refresh quote' : 'Launch token + first buy (' + poolDraft.costQuote.netWalletDebitSol + ' SOL simulated debit)'} <ArrowUpRight size={15} />
                    </button>
                  ) : null}
                </>
              )}
              {launchError ? <div className="wl-studio-error" role="alert">{launchError}</div> : null}
              <small>PoolConfig: {configReceipt ? 'created and confirmed' : reusedConfigAddress ? 'existing config verified and reused' : configDraft ? 'quoted; awaiting approval' : 'not prepared'} · Pool: {poolReceipt ? 'confirmed and read back' : poolDraft ? 'quoted; awaiting approval' : 'not prepared'}</small>
            </section>
          ) : null}
        </form>

        <aside className="wl-studio-side">
          <section className="wl-studio-panel wl-protocol-card">
            <div className="wl-studio-panel-head"><div><span>PROTOCOL PROFILE</span><h2>DBC launch target</h2></div><CheckCircle2 size={18} /></div>
            <dl>
              <div><dt>Bonding curve</dt><dd>Meteora DBC</dd></div>
              <div><dt>Graduation</dt><dd>DAMM v2</dd></div>
              <div><dt>Quote token</dt><dd>Native SOL / WSOL</dd></div>
              <div><dt>Blitz quote-reserve threshold</dt><dd>14.617236932 SOL</dd></div>
              <div><dt>Titan quote-reserve threshold</dt><dd>30.995538807 SOL</dd></div>
              <div><dt>Anti-sniper opening fee</dt><dd>99%</dd></div>
              <div><dt>Selected decay</dt><dd>{antiSniperDecayMode} / {Number(antiSniperDurationSeconds) / 60} min</dd></div>
              <div><dt>Selected ending fee</dt><dd>{endingFeePreset === 'custom' ? customEndingFeePercent + '%' : endingFeePreset + '%'}</dd></div>
              <div><dt>LP allocation target</dt><dd>50% creator / 50% partner</dd></div>
            </dl>
            <p>The selected schedule is timestamp-based and decays once per second from 99% to the creator-selected 1%–5% ending fee. The launch’s bundled first buy uses Meteora’s minimum-fee first-swap exception; subsequent DBC trades follow the 99% decay schedule. The DBC anti-sniper fee is separate from the 1.00% DAMM v2 graduated-pool fee. These settings are immutable in the PoolConfig.</p>
          </section>

          <section className="wl-studio-panel wl-live-coin-preview" aria-live="polite" aria-label="Live token appearance preview">
            <div className="wl-studio-panel-head"><div><span>LIVE PREVIEW · UPDATES AS YOU EDIT</span><h2>How your coin will appear</h2></div><FileImage size={18} /></div>
            <div className="wl-live-coin-card">
              <div className="wl-live-coin-identity">
                <div className="wl-live-coin-avatar">
                  {preview ? <Image src={preview} alt="Selected token logo" width={76} height={76} unoptimized /> : <FileImage size={27} />}
                </div>
                <div className="wl-live-coin-title"><strong>{name.trim() || 'Your token name'}</strong><span>{symbol.trim() || 'TICKER'} · Solana</span></div>
              </div>
              <p className="wl-live-coin-description">{description.trim() || 'Your token description will appear here once you add it.'}</p>
              <div className="wl-live-coin-socials">
                {twitter ? <span>X linked</span> : null}{telegram ? <span>Telegram linked</span> : null}{website ? <span>Website linked</span> : null}
                {!twitter && !telegram && !website ? <span>Add social links to show them here</span> : null}
              </div>
              <div className="wl-live-coin-specs">
                <div><span>Launch profile</span><strong>{tier.toUpperCase()}</strong></div>
                <div><span>FDV target</span><strong>{tier === 'blitz' ? '18 → 35 SOL' : '28 → 85 SOL'}</strong></div>
                <div><span>Total supply</span><strong>{(tier === 'titan' ? 1_000_000_000 : Number(tokenSupply) || 0).toLocaleString('en-US')}</strong></div>
                <div><span>Token decimals</span><strong>{tokenDecimals}</strong></div>
                <div><span>Anti-sniper</span><strong>99% → {endingFeePreset === 'custom' ? customEndingFeePercent : endingFeePreset}%</strong></div>
                <div><span>Fee decay</span><strong>{antiSniperDecayMode} · {Number(antiSniperDurationSeconds) / 60} min</strong></div>
                <div><span>Graduation</span><strong>DAMM v2</strong></div>
                <div><span>WELP launch fee</span><strong>0.01 SOL</strong></div>
              </div>
              <div className="wl-live-coin-preview-footer"><span>METEORA DBC · SOLANA</span><span>{pinned ? 'METADATA PINNED' : 'DRAFT PREVIEW'}</span></div>
            </div>
            <p className="wl-live-coin-preview-note">This is a live design preview of the details you entered, not a live market listing. Final on-chain values are rechecked against the transaction quote before you approve in your wallet.</p>
          </section>

          <section className="wl-studio-panel wl-studio-result">
            <div className="wl-studio-panel-head"><div><span>METADATA RESULT</span><h2>Public IPFS record</h2></div><FileImage size={18} /></div>
            {pinned ? (
              <div className="wl-pinned-result"><CheckCircle2 size={20} /><strong>Metadata pinned</strong><small>Image</small><code>{pinned.imageUri}</code><small>Metaplex JSON metadata</small><code>{pinned.metadataUri}</code></div>
            ) : <p className="wl-studio-muted">After uploading, the image and metadata JSON will be pinned separately. The metadata URI can then be used by a supported DBC create-pool transaction.</p>}
          </section>

          <div className="wl-studio-lock"><div><strong>Metadata must be pinned before launch</strong><span>After publishing metadata, prepare the creator-owned PoolConfig cost quote, approve its setup, then review and approve one atomic pool-creation + initial-buy transaction.</span></div></div>
        </aside>
      </div> : (
        <section className="wl-studio-panel wl-studio-draft-gate" role="status">
          <div className="wl-studio-panel-head"><div><span>WALLET-SCOPED LOCAL DRAFT</span><h2>{connectedAddress ? 'Restoring your launch settings' : 'Connect your wallet to begin'}</h2></div><LockKeyhole size={18} /></div>
          <p>{connectedAddress
            ? 'WELP is loading only the draft associated with the connected public wallet address.'
            : 'Connect the wallet that should own this draft. Your settings will be kept in this browser profile under that wallet address and will not be shown when a different wallet is connected.'}</p>
        </section>
      )}
    </main>
  );
}
