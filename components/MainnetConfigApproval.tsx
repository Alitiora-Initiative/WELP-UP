'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useConnect, useConnectedWallet, useDisconnect, useWallets } from '@solana/kit-plugin-wallet/react';
import { mainnetClient } from '@/components/Providers';
import {
  discardWelpMainnetConfigDraft,
  isWelpMainnetConfigDraftPending,
  prepareWelpMainnetConfig,
  submitWelpMainnetConfig,
  type MainnetConfigDraft,
  type MainnetConfigProfile,
  type MainnetConfigReceipt,
  type MainnetConfigTier,
} from '@/lib/launchpad/mainnet-config-transactions';
import type { CreateWelpConfigInput } from '@/lib/launchpad/browser-transactions';
import type { WelpAntiSniperDecayMode, WelpAntiSniperDurationSeconds, WelpTokenDecimals } from '@/lib/launchpad/meteora-config';
import { createMeteoraWalletSession } from '@/lib/meteora-wallet';
import { connectWalletWithTimeout } from '@/lib/client/wallet-connect';
import { PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';
import { MAINNET_PARTNER_INITIALIZATION_HISTORY } from '@/src/config/mainnet-initialization-history';

const TIERS: Array<{ tier: MainnetConfigTier; name: string; initialFdv: string; graduationFdv: string; threshold: string }> = [
  { tier: 'blitz', name: 'Blitz', initialFdv: '18 SOL', graduationFdv: '35 SOL', threshold: '14.617236932 SOL' },
  { tier: 'titan', name: 'Titan', initialFdv: '28 SOL', graduationFdv: '85 SOL', threshold: '30.995538807 SOL' },
];

type ConnectedSession = NonNullable<ReturnType<typeof createMeteoraWalletSession>>;

function isPartnerConfigImmutable(tier: MainnetConfigTier): boolean {
  return tier === 'blitz' || tier === 'titan';
}

type CompletedTier = {
  configAddress: string;
  profile: MainnetConfigProfile;
  signature?: string;
  explorerUrl?: string;
  alreadyInitialized: boolean;
};

function completedTitanReceiptFromHistory(): CompletedTier {
  const receipt = MAINNET_PARTNER_INITIALIZATION_HISTORY.titan;
  const endingFeeBps = Math.round(Number(receipt.profile.endingFeeCapPercent) * 100);
  return {
    configAddress: receipt.configAddress,
    signature: receipt.signature,
    explorerUrl: 'https://explorer.solana.com/tx/' + receipt.signature + '?cluster=mainnet-beta',
    alreadyInitialized: true,
    profile: {
      totalTokenSupply: receipt.profile.totalTokenSupply,
      tokenDecimals: receipt.profile.tokenDecimals as WelpTokenDecimals,
      antiSniper: {
        durationSeconds: receipt.profile.antiSniperDurationSeconds as WelpAntiSniperDurationSeconds,
        decayMode: receipt.profile.antiSniperDecayMode as WelpAntiSniperDecayMode,
        endingFeeBps,
        actualEndingFeeBps: endingFeeBps,
      },
    },
  };
}

type MainnetConfigSelection = {
  tokenSupply: string;
  tokenDecimals: string;
  durationSeconds: string;
  decayMode: WelpAntiSniperDecayMode;
  endingFeePercent: string;
};

type VerifiedTierSnapshot = {
  tier: MainnetConfigTier;
  ok: boolean;
  state: string;
  address: string;
  partnerFeeClaimer?: string;
  leftoverReceiver?: string;
  isPartnerOwned?: boolean;
  config?: {
    tokenDecimals: number;
    tokenSupplyRaw: string;
    feeSchedule?: {
      durationSeconds: number | null;
      decayMode: WelpAntiSniperDecayMode | null;
      actualEndingFeeBps: number | null;
    };
  };
};

type DiscoveryResponse = { tiers?: VerifiedTierSnapshot[] };

type UncertainSubmission = {
  tier: MainnetConfigTier;
  signature: string;
  configAddress: string;
  recordedAt: string;
};

const UNCERTAIN_SUBMISSION_STORAGE_KEY = 'welp_mainnet_config_uncertain_submission';

function completedTierFromSnapshot(snapshot: VerifiedTierSnapshot): CompletedTier | null {
  const config = snapshot.config;
  const schedule = config?.feeSchedule;
  const decimals = Number(config?.tokenDecimals);
  const durationSeconds = Number(schedule?.durationSeconds);
  const actualEndingFeeBps = Number(schedule?.actualEndingFeeBps);
  const decayMode = schedule?.decayMode;
  if (
    !config
    || !Number.isSafeInteger(decimals)
    || ![6, 7, 8, 9].includes(decimals)
    || !Number.isSafeInteger(durationSeconds)
    || ![60, 120, 180, 240, 300].includes(durationSeconds)
    || !Number.isSafeInteger(actualEndingFeeBps)
    || actualEndingFeeBps < 100
    || actualEndingFeeBps > 500
    || (decayMode !== 'linear' && decayMode !== 'exponential')
  ) return null;

  let rawSupply: bigint;
  try {
    rawSupply = BigInt(config.tokenSupplyRaw);
  } catch {
    return null;
  }
  const divisor = 10n ** BigInt(decimals);
  if (rawSupply <= 0n || rawSupply % divisor !== 0n) return null;
  const wholeSupply = rawSupply / divisor;
  if (wholeSupply > BigInt(Number.MAX_SAFE_INTEGER)) return null;

  return {
    configAddress: snapshot.address,
    profile: {
      totalTokenSupply: Number(wholeSupply),
      tokenDecimals: decimals as WelpTokenDecimals,
      antiSniper: {
        durationSeconds: durationSeconds as WelpAntiSniperDurationSeconds,
        decayMode,
        // The originally selected cap is not stored on-chain; show the decoded actual terminal fee.
        endingFeeBps: actualEndingFeeBps,
        actualEndingFeeBps,
      },
    },
    alreadyInitialized: true,
  };
}

async function readVerifiedPartnerConfigs(): Promise<VerifiedTierSnapshot[]> {
  const response = await fetch('/api/meteora-dbc/status?admin-refresh=' + Date.now(), {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error('Live Mainnet PoolConfig discovery returned HTTP ' + response.status + '. No new configuration transaction will be prepared.');
  }
  const payload = await response.json() as DiscoveryResponse;
  if (!Array.isArray(payload.tiers)) {
    throw new Error('Live Mainnet PoolConfig discovery returned an incomplete response. No new configuration transaction will be prepared.');
  }
  // Keep both verified accounts and recognizable-but-unsupported partner
  // candidates. An existing candidate with the wrong immutable profile must
  // block Titan creation; it is not the same as an absent account.
  return payload.tiers.filter((item) =>
    item.partnerFeeClaimer === PARTNER_FEE_CLAIMER
    && item.leftoverReceiver === PARTNER_FEE_CLAIMER
    && item.isPartnerOwned === true
    && Boolean(item.address),
  );
}

const DEFAULT_SELECTION: MainnetConfigSelection = {
  tokenSupply: '1000000000',
  tokenDecimals: '6',
  durationSeconds: '180',
  decayMode: 'exponential',
  endingFeePercent: '1',
};

function short(value: string): string {
  return value.slice(0, 6) + '…' + value.slice(-5);
}

type MobileWalletId = 'trust' | 'phantom' | 'solflare' | 'metamask' | 'backpack';

function walletIdFromName(name: string): MobileWalletId | null {
  const value = name.toLowerCase();
  if (value.includes('trust')) return 'trust';
  if (value.includes('phantom')) return 'phantom';
  if (value.includes('solflare')) return 'solflare';
  if (value.includes('metamask')) return 'metamask';
  if (value.includes('backpack')) return 'backpack';
  return null;
}

function clearWalletConnectIntent(url: URL) {
  url.searchParams.delete('welp_wallet_connect');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}

export function MainnetConfigApproval() {
  const connected = useConnectedWallet(mainnetClient);
  // Wallet Standard permits either signTransaction or signAndSendTransaction.
  // Trust Wallet in-app browsers may expose the latter without the former.
  const wallets = useWallets(mainnetClient).filter((wallet) =>
    wallet.chains.includes('solana:mainnet')
    && (
      wallet.features.includes('solana:signTransaction')
      || wallet.features.includes('solana:signAndSendTransaction')
    ),
  );
  const connect = useConnect(mainnetClient);
  const dispatchConnectAsync = connect.dispatchAsync;
  const resetConnect = connect.reset;
  const connectIsRunning = connect.isRunning;
  const disconnect = useDisconnect(mainnetClient);
  const walletAddress = connected?.account.address ?? '';
  const session: ConnectedSession | null = connected
    ? createMeteoraWalletSession(connected.wallet, connected.account, 'solana:mainnet')
    : null;
  const [drafts, setDrafts] = useState<Partial<Record<MainnetConfigTier, MainnetConfigDraft>>>({});
  const draftRef = useRef<Partial<Record<MainnetConfigTier, MainnetConfigDraft>>>({});
  const [completed, setCompleted] = useState<Partial<Record<MainnetConfigTier, CompletedTier>>>(() => ({
    titan: completedTitanReceiptFromHistory(),
  }));
  const [discoveryState, setDiscoveryState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [blitzVerified, setBlitzVerified] = useState(false);
  const [titanVerified, setTitanVerified] = useState(false);
  const [uncertainSubmission, setUncertainSubmission] = useState<UncertainSubmission | null>(null);
  const [selections, setSelections] = useState<Record<MainnetConfigTier, MainnetConfigSelection>>({
    blitz: { ...DEFAULT_SELECTION },
    titan: { ...DEFAULT_SELECTION },
  });
  const [busy, setBusy] = useState<MainnetConfigTier | ''>('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [connectionError, setConnectionError] = useState('');
  const [connectionPending, setConnectionPending] = useState(false);
  const mobileAutoConnectAttempted = useRef(false);

  const walletMatches = walletAddress === PARTNER_FEE_CLAIMER;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(UNCERTAIN_SUBMISSION_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<UncertainSubmission>;
        const finalizedTitan = MAINNET_PARTNER_INITIALIZATION_HISTORY.titan;
        if (
          parsed.signature === finalizedTitan.signature
          || parsed.configAddress === finalizedTitan.configAddress
        ) {
          window.localStorage.removeItem(UNCERTAIN_SUBMISSION_STORAGE_KEY);
          return;
        }
        if (
          parsed.tier === 'titan'
          && typeof parsed.signature === 'string'
          && typeof parsed.configAddress === 'string'
          && typeof parsed.recordedAt === 'string'
        ) {
          setUncertainSubmission(parsed as UncertainSubmission);
        }
      } catch {
        window.localStorage.removeItem(UNCERTAIN_SUBMISSION_STORAGE_KEY);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function updateSelection(
    tier: MainnetConfigTier,
    field: keyof MainnetConfigSelection,
    value: string,
  ) {
    if (isPartnerConfigImmutable(tier)) return;
    const oldDraft = draftRef.current[tier];
    if (oldDraft) discardWelpMainnetConfigDraft(oldDraft);
    delete draftRef.current[tier];
    setDrafts((current) => ({ ...current, [tier]: undefined }));
    setCompleted((current) => ({ ...current, [tier]: undefined }));
    setSelections((current) => ({
      ...current,
      [tier]: { ...current[tier], [field]: value },
    }));
  }

  function selectedInput(tier: MainnetConfigTier): CreateWelpConfigInput {
    const selection = selections[tier];
    const totalTokenSupply = tier === 'titan' ? 1_000_000_000 : Number(selection.tokenSupply);
    const tokenDecimals = Number(selection.tokenDecimals);
    const durationSeconds = Number(selection.durationSeconds);
    const endingFeePercent = Number(selection.endingFeePercent);
    if (!Number.isSafeInteger(totalTokenSupply) || totalTokenSupply < 1 || totalTokenSupply > 1_000_000_000) {
      throw new Error('Blitz supply must be a positive whole-token amount up to 1,000,000,000.');
    }
    if (![6, 7, 8, 9].includes(tokenDecimals)) {
      throw new Error('Choose 6, 7, 8 or 9 base-token decimals.');
    }
    if (![60, 120, 180, 240, 300].includes(durationSeconds)) {
      throw new Error('Choose an anti-sniper duration from 1 to 5 minutes.');
    }
    if (!Number.isFinite(endingFeePercent) || endingFeePercent < 1 || endingFeePercent > 5) {
      throw new Error('Choose an anti-sniper ending fee from 1% to 5%.');
    }
    return {
      tier,
      totalTokenSupply,
      tokenDecimals: tokenDecimals as WelpTokenDecimals,
      antiSniper: {
        durationSeconds: durationSeconds as WelpAntiSniperDurationSeconds,
        decayMode: selection.decayMode,
        endingFeeBps: Math.round(endingFeePercent * 100),
      },
    };
  }

  async function refreshVerifiedPartnerConfigs(): Promise<{ titan: CompletedTier; titanFound: true }> {
    const verified = await readVerifiedPartnerConfigs();
    const blitzHistory = MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz;
    const matchingBlitz = verified.find((item) =>
      item.tier === 'blitz' && item.address === blitzHistory.configAddress,
    );
    setBlitzVerified(Boolean(matchingBlitz?.ok));

    const titanHistory = MAINNET_PARTNER_INITIALIZATION_HISTORY.titan;
    const titanCandidates = verified.filter((item) => item.tier === 'titan');
    const titanSnapshot = titanCandidates.find((item) => item.address === titanHistory.configAddress);
    const unexpectedTitan = titanCandidates.find((item) => item.address !== titanHistory.configAddress);
    const titanCompleted = titanSnapshot?.ok ? completedTierFromSnapshot(titanSnapshot) : null;

    if (unexpectedTitan) {
      setTitanVerified(false);
      setDiscoveryState('unavailable');
      throw new Error('A different partner-owned Titan candidate was discovered. Titan is already initialized in the recorded receipt, so WELP will not prepare or submit another Titan setup transaction.');
    }
    if (!titanSnapshot || !titanSnapshot.ok || !titanCompleted) {
      setTitanVerified(false);
      setDiscoveryState('unavailable');
      throw new Error('The finalized Titan receipt is recorded, but live RPC has not verified its exact PoolConfig profile. Titan remains locked; do not retry or create another config.');
    }

    const receipt: CompletedTier = {
      ...titanCompleted,
      signature: titanHistory.signature,
      explorerUrl: 'https://explorer.solana.com/tx/' + titanHistory.signature + '?cluster=mainnet-beta',
      alreadyInitialized: true,
    };
    setTitanVerified(true);
    setCompleted((current) => ({ ...current, titan: receipt }));
    setUncertainSubmission(null);
    try {
      window.localStorage.removeItem(UNCERTAIN_SUBMISSION_STORAGE_KEY);
    } catch {
      // Live verified chain state still closes Titan if browser storage is unavailable.
    }
    setDiscoveryState('ready');
    return { titan: receipt, titanFound: true };
  }

  const requestWalletConnection = useCallback(async (wallet: (typeof wallets)[number]) => {
    setConnectionError('');
    setConnectionPending(true);
    try {
      await connectWalletWithTimeout(() => dispatchConnectAsync(wallet), resetConnect, 30_000);
    } catch (caught) {
      setConnectionError(caught instanceof Error ? caught.message : 'The wallet did not complete the connection request.');
    } finally {
      setConnectionPending(false);
    }
  }, [dispatchConnectAsync, resetConnect]);

  useEffect(() => {
    let active = true;
    void readVerifiedPartnerConfigs()
      .then((verified) => {
        if (!active) return;
        const blitzHistory = MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz;
        const matchingBlitz = verified.find((item) => item.tier === 'blitz' && item.address === blitzHistory.configAddress);
        setBlitzVerified(Boolean(matchingBlitz?.ok));

        const titanHistory = MAINNET_PARTNER_INITIALIZATION_HISTORY.titan;
        const titanCandidates = verified.filter((item) => item.tier === 'titan');
        const titanSnapshot = titanCandidates.find((item) => item.address === titanHistory.configAddress);
        const unexpectedTitan = titanCandidates.find((item) => item.address !== titanHistory.configAddress);
        const titanCompleted = titanSnapshot?.ok ? completedTierFromSnapshot(titanSnapshot) : null;
        if (unexpectedTitan || !titanSnapshot || !titanSnapshot.ok || !titanCompleted) {
          setTitanVerified(false);
          setDiscoveryState('unavailable');
          return;
        }
        const receipt: CompletedTier = {
          ...titanCompleted,
          signature: titanHistory.signature,
          explorerUrl: 'https://explorer.solana.com/tx/' + titanHistory.signature + '?cluster=mainnet-beta',
          alreadyInitialized: true,
        };
        setTitanVerified(true);
        setCompleted((current) => ({ ...current, titan: receipt }));
        setUncertainSubmission(null);
        try {
          window.localStorage.removeItem(UNCERTAIN_SUBMISSION_STORAGE_KEY);
        } catch {
          // Live verified chain state still closes Titan if browser storage is unavailable.
        }
        setDiscoveryState('ready');
      })
      .catch(() => {
        if (active) setDiscoveryState('unavailable');
      });
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    for (const draft of Object.values(draftRef.current)) {
      if (draft) discardWelpMainnetConfigDraft(draft);
    }
  }, []);

  useEffect(() => {
    if (!walletMatches) {
      for (const [tier, draft] of Object.entries(draftRef.current) as Array<[MainnetConfigTier, MainnetConfigDraft]>) {
        if (draft) discardWelpMainnetConfigDraft(draft);
        delete draftRef.current[tier];
      }
    }
  }, [walletMatches]);

  // Mobile wallet handoffs return here with the selected wallet ID. The
  // in-app browser's injected Wallet Standard provider is then connected.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const returnUrl = new URL(window.location.href);
    const requestedWallet = returnUrl.searchParams.get('welp_wallet_connect') as MobileWalletId | null;
    if (!requestedWallet) return;

    if (connected) {
      clearWalletConnectIntent(returnUrl);
      return;
    }
    if (connectIsRunning || connectionPending || mobileAutoConnectAttempted.current) return;
    const wallet = wallets.find((candidate) => walletIdFromName(candidate.name) === requestedWallet);
    if (!wallet) return;

    mobileAutoConnectAttempted.current = true;
    clearWalletConnectIntent(returnUrl);
    const timer = window.setTimeout(() => { void requestWalletConnection(wallet); }, 0);
    return () => window.clearTimeout(timer);
  }, [wallets, connected, connectIsRunning, connectionPending, requestWalletConnection]);

  function connectWallet(wallet: (typeof wallets)[number]) {
    void requestWalletConnection(wallet);
  }

  function openInMobileWallet(wallet: MobileWalletId) {
    const returnUrl = new URL(window.location.href);
    returnUrl.searchParams.set('welp_wallet_connect', wallet);
    const appUrl = returnUrl.toString();
    const encodedUrl = encodeURIComponent(appUrl);
    const encodedOrigin = encodeURIComponent(window.location.origin);
    let deepLink: string;

    switch (wallet) {
      case 'trust': {
        const url = new URL('https://link.trustwallet.com/open_url');
        url.searchParams.set('coin_id', '501');
        url.searchParams.set('url', appUrl);
        deepLink = url.toString();
        break;
      }
      case 'phantom':
        deepLink = `https://phantom.app/ul/browse/${encodedUrl}?ref=${encodedOrigin}`;
        break;
      case 'solflare':
        deepLink = `https://solflare.com/ul/v1/browse/${encodedUrl}?ref=${encodedOrigin}`;
        break;
      case 'metamask': {
        const dappUrl = returnUrl.host + returnUrl.pathname + returnUrl.search + returnUrl.hash;
        deepLink = 'https://link.metamask.io/dapp/' + encodeURIComponent(dappUrl);
        break;
      }
      case 'backpack':
        deepLink = `https://backpack.app/ul/v1/browse/${encodedUrl}?ref=${encodedOrigin}`;
        break;
    }

    window.location.assign(deepLink);
  }

  async function prepare(tier: MainnetConfigTier) {
    if (isPartnerConfigImmutable(tier)) {
      setError(
        tier === 'titan'
          ? 'Titan is already initialized and permanently closed to repeat setup. Its finalized receipt is shown below; no new transaction can be prepared.'
          : 'Blitz is already initialized. Its immutable partner PoolConfig is closed to repeat initialization.',
      );
      return;
    }
    if (discoveryState !== 'ready') {
      setError('Live Mainnet config discovery is unavailable. Titan preparation is paused to prevent a duplicate setup payment.');
      return;
    }
    if (!session || !walletMatches) {
      setError('Connect a supported Solana Mainnet wallet with the exact WELP fee-claimer address before preparing a Mainnet transaction.');
      return;
    }
    setError('');
    setMessage('');
    setBusy(tier);
    const oldDraft = draftRef.current[tier];
    if (oldDraft) discardWelpMainnetConfigDraft(oldDraft);
    delete draftRef.current[tier];
    setDrafts((current) => ({ ...current, [tier]: undefined }));
    try {
      // Freshly discover again immediately before drafting Titan. If an earlier
      // wallet request landed, reuse the verified account rather than paying twice.
      const onChain = await refreshVerifiedPartnerConfigs();
      if (onChain.titanFound && onChain.titan) {
        setMessage('Titan already has a verified partner-owned Mainnet PoolConfig. No new transaction was prepared and no SOL was spent.');
        return;
      }
      const input = selectedInput(tier);
      const result = await prepareWelpMainnetConfig(session, input);
      if (result.status === 'already_initialized') {
        setCompleted((current) => ({
          ...current,
          [tier]: { configAddress: result.configAddress, profile: result.profile, alreadyInitialized: true },
        }));
        setMessage(result.tier.toUpperCase() + ' already has a matching verified Mainnet PoolConfig. No SOL was spent.');
      } else if (result.status === 'insufficient_funds') {
        setMessage(
          'Your wallet needs ' + result.quote.fundingGapSol +
          ' SOL more. The live cost is ' + result.quote.totalDebitSol +
          ' SOL (rent ' + result.quote.rentSol +
          ' SOL + transaction fee ' + result.quote.transactionFeeSol +
          ' SOL). Fund the connected wallet, then prepare a fresh transaction.',
        );
      } else {
        draftRef.current[tier] = result.draft;
        setDrafts((current) => ({ ...current, [tier]: result.draft }));
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not prepare the Mainnet PoolConfig transaction.');
    } finally {
      setBusy('');
    }
  }

  async function submit(tier: MainnetConfigTier) {
    if (isPartnerConfigImmutable(tier)) {
      setError(
        tier === 'titan'
          ? 'Titan is already initialized and permanently closed to repeat setup. No second transaction will be submitted.'
          : 'Blitz is already initialized and closed to a second setup transaction.',
      );
      return;
    }
    const draft = draftRef.current[tier];
    if (!session || !walletMatches || !draft) {
      setError('The prepared transaction or approved wallet is no longer available. Prepare the transaction again.');
      return;
    }
    setError('');
    setMessage('Your wallet should now show the ' + tier.toUpperCase() + ' transaction. Review it there and approve only if the details match.');
    setBusy(tier);
    try {
      const receipt: MainnetConfigReceipt = await submitWelpMainnetConfig(session, draft);
      delete draftRef.current[tier];
      setDrafts((current) => ({ ...current, [tier]: undefined }));
      setCompleted((current) => ({
        ...current,
        [tier]: {
          configAddress: receipt.configAddress,
          profile: draft.profile,
          signature: receipt.signature,
          explorerUrl: receipt.explorerUrl,
          alreadyInitialized: false,
        },
      }));
      setUncertainSubmission(null);
      try {
        window.localStorage.removeItem(UNCERTAIN_SUBMISSION_STORAGE_KEY);
      } catch {
        // Verified on-chain state is authoritative even if storage is unavailable.
      }
      setMessage(receipt.tier.toUpperCase() + ' Mainnet PoolConfig confirmed and verified on-chain. This did not create or launch a token.');
    } catch (caught) {
      // Keep the reviewed quote available only when the wallet explicitly
      // rejected before signing/submission (e.g. Wallet Standard account check).
      if (!isWelpMainnetConfigDraftPending(draft)) {
        delete draftRef.current[tier];
        setDrafts((current) => ({ ...current, [tier]: undefined }));
      }
      let detail = caught instanceof Error ? caught.message : 'The Mainnet PoolConfig transaction was not confirmed.';
      const submittedSignature = detail.match(/Transaction was submitted with signature ([1-9A-HJ-NP-Za-km-z]{70,100})/i)?.[1];
      if (tier === 'titan' && submittedSignature) {
        const pending: UncertainSubmission = {
          tier: 'titan',
          signature: submittedSignature,
          configAddress: draft.configAddress,
          recordedAt: new Date().toISOString(),
        };
        setUncertainSubmission(pending);
        try {
          window.localStorage.setItem(UNCERTAIN_SUBMISSION_STORAGE_KEY, JSON.stringify(pending));
        } catch {
          detail += ' Browser storage is unavailable. Do not retry; inspect the submitted signature before leaving this page.';
        }
      }
      setError(detail);
      setMessage('');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className="wl-mainnet-admin" aria-labelledby="wl-mainnet-admin-title">
      <div className="wl-mainnet-admin-heading">
        <div>
          <span>ADMIN · MAINNET POOLCONFIG</span>
          <h2 id="wl-mainnet-admin-title">Admin: Mainnet Partner Configurations</h2>
          <p>Both shared partner-owned PoolConfigs, Blitz and Titan, are already finalized on Solana Mainnet and permanently closed to repeat setup. This page is a read-only initialization record; no further partner PoolConfig transaction or wallet approval is required. These partner-owned configs do not launch tokens. Creator-owned configs use a separate flow through Launch a token. Mainnet DBC buys and sells are enabled on the trade desk for verified, non-graduated WELP pools. Original creators can claim eligible DBC trading fees for verified, non-migrated WELP pools; the configured WELP partner fee-claimer can claim partner DBC trading fees across verified, non-migrated pools. WELP’s verified DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. This is configuration, not proof of a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard WSOL rule does not establish automatic migration. Other conditional keeper rules have not been verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification.</p>
        </div>
        <div className="wl-mainnet-network-tag">SOLANA MAINNET</div>
      </div>

      <article className="wl-mainnet-tier wl-mainnet-public-initialized" aria-label="Blitz initialization record">
        <div className="wl-mainnet-tier-title">
          <div><strong>Blitz · Initialized</strong><span>18 SOL initial FDV · 35 SOL graduation FDV</span></div>
          <small>14.617236932 SOL quote reserve</small>
        </div>
        <div className="wl-mainnet-complete wl-mainnet-initialized-panel">
          <strong>BLITZ INITIALIZED · SETUP CLOSED</strong>
          <span>Finalized on Solana Mainnet on {MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.initializedAtNairobi}.</span>
          <span>{blitzVerified ? 'Live RPC discovery has verified this exact PoolConfig and partner fee-claimer.' : discoveryState === 'unavailable' ? 'The finalized transaction record is retained; live RPC discovery is temporarily unavailable. Duplicate initialization stays disabled.' : 'Checking the on-chain PoolConfig against the finalized transaction record…'}</span>
          <span>1,000,000,000 tokens · 6 decimals · 99% opening fee · 3-minute exponential decay.</span>
          <code>{MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.configAddress}</code>
          <a href={'https://explorer.solana.com/tx/' + MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.signature + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">View finalized Blitz transaction</a>
          <button className="wl-mainnet-prepare wl-mainnet-initialized-button" type="button" disabled aria-disabled="true">Blitz initialized</button>
          <details className="wl-mainnet-expense-details">
            <summary>View itemized Blitz initialization expenses</summary>
            <div className="wl-mainnet-expense-rows">
              <div><span>PoolConfig rent-exempt deposit</span><strong>{MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.expenses.poolConfigRentSol} SOL</strong></div>
              <div><span>Solana network fee</span><strong>{MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.expenses.networkFeeSol} SOL</strong></div>
              <div className="wl-mainnet-expense-total"><span>Total actually paid</span><strong>{MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.expenses.totalSol} SOL · {MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.approximateUsdAtConfirmation}</strong></div>
              <p>USD reference price at confirmation: {MAINNET_PARTNER_INITIALIZATION_HISTORY.blitz.explorerSolUsdAtConfirmation} per SOL. The separate 0.01 SOL creator pool-creation fee was not charged for this PoolConfig initialization; it applies only when a creator creates a new token pool.</p>
            </div>
          </details>
        </div>
      </article>

      {uncertainSubmission?.tier === 'titan' ? (
        <article className="wl-mainnet-tier wl-mainnet-uncertain" aria-live="polite">
          <div className="wl-mainnet-tier-title">
            <div><strong>Titan · Submission outcome uncertain</strong><span>Duplicate setup is locked until the signature is checked.</span></div>
          </div>
          <div className="wl-mainnet-complete">
            <strong>RETRY LOCKED · DO NOT APPROVE ANOTHER REQUEST</strong>
            <span>WELP received a wallet signature but has not completed final on-chain verification. A blockhash timeout or RPC read error does not prove that the transaction failed.</span>
            <code>{uncertainSubmission.configAddress}</code>
            <a href={'https://explorer.solana.com/tx/' + encodeURIComponent(uncertainSubmission.signature) + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">Inspect submitted Titan signature</a>
          </div>
        </article>
      ) : null}

      {!session ? (
        <div className="wl-mainnet-connect">
          <p>Connect the wallet that owns the WELP partner fee-claimer address. WELP will never ask for your recovery phrase or private key.</p>
          {wallets.length ? wallets.map((wallet) => (
            <button key={wallet.name} type="button" onClick={() => connectWallet(wallet)} disabled={connectionPending || connectIsRunning}>
              {connectionPending || connectIsRunning ? 'Connecting…' : 'Connect ' + wallet.name}
            </button>
          )) : (
            <>
              <p className="wl-mainnet-muted">No compatible Solana Mainnet wallet is injected into this browser. Choose a wallet below to open WELP-UP inside that wallet&apos;s browser; WELP will then request connection approval.</p>
              
            </>
          )}
          {connectionPending || connectIsRunning ? (
            <p className="wl-mainnet-message" role="status">Approve the connection request in your wallet, then return here.</p>
          ) : null}
          {connectionError || (connect.error instanceof Error ? connect.error.message : '') ? (
            <p className="wl-mainnet-error" role="alert">{connectionError || (connect.error as Error).message}</p>
          ) : null}
          <div className="wl-mainnet-mobile-wallets" aria-label="Open WELP in a mobile wallet">
            <span>OPEN IN WALLET APP</span>
            <div>
              <button type="button" onClick={() => openInMobileWallet('phantom')}>Phantom</button>
              <button type="button" onClick={() => openInMobileWallet('solflare')}>Solflare</button>
              <button type="button" onClick={() => openInMobileWallet('trust')}>Trust Wallet</button>
              <button type="button" onClick={() => openInMobileWallet('metamask')}>MetaMask</button>
              <button type="button" onClick={() => openInMobileWallet('backpack')}>Backpack</button>
            </div>
          </div>
        </div>
      ) : !walletMatches ? (
        <div className="wl-mainnet-connect">
          <p className="wl-mainnet-error">The connected account does not match the configured partner fee-claimer wallet.</p>
          <p>Required: <code>{PARTNER_FEE_CLAIMER}</code></p>
          <p>Connected: <code>{walletAddress}</code></p>
          <button type="button" onClick={() => disconnect.dispatch()} disabled={disconnect.isRunning}>Disconnect this wallet</button>
        </div>
      ) : (
        <>
          <div className="wl-mainnet-wallet-row">
            <span>CONNECTED WALLET · {connected?.wallet.name}</span>
            <code>{short(walletAddress)}</code>
            <span className="wl-mainnet-match">ADDRESS MATCHED</span>
          </div>
          <div className="wl-mainnet-tiers">
            {TIERS.filter((item) => item.tier === 'titan').map((item) => {
              const draft = walletMatches ? drafts[item.tier] : undefined;
              const result = completed[item.tier];
              return (
                <article className="wl-mainnet-tier" key={item.tier}>
                  <div className="wl-mainnet-tier-title">
                    <div><strong>{item.name}</strong><span>{item.initialFdv} initial · {item.graduationFdv} graduation</span></div>
                    <small>{item.threshold} quote reserve</small>
                  </div>
                  <div className="wl-mainnet-profile">
                    <label>
                      <span>Whole-token supply</span>
                      <input type="number" inputMode="numeric" min="1" max="1000000000" step="1" value={item.tier === 'titan' ? '1000000000' : selections[item.tier].tokenSupply} disabled={item.tier === 'titan' || Boolean(busy)} onChange={(event) => updateSelection(item.tier, 'tokenSupply', event.target.value)} />
                      <small>{item.tier === 'titan' ? 'Titan is fixed at 1,000,000,000.' : 'Blitz accepts any positive whole-token supply up to 1 billion.'}</small>
                    </label>
                    <label>
                      <span>Base-token decimals</span>
                      <select value={selections[item.tier].tokenDecimals} disabled={Boolean(result) || Boolean(busy)} onChange={(event) => updateSelection(item.tier, 'tokenDecimals', event.target.value)}>
                        <option value="6">6 decimals</option><option value="7">7 decimals</option><option value="8">8 decimals</option><option value="9">9 decimals</option>
                      </select>
                    </label>
                    <label>
                      <span>Anti-sniper duration</span>
                      <select value={selections[item.tier].durationSeconds} disabled={Boolean(result) || Boolean(busy)} onChange={(event) => updateSelection(item.tier, 'durationSeconds', event.target.value)}>
                        <option value="60">1 minute</option><option value="120">2 minutes</option><option value="180">3 minutes</option><option value="240">4 minutes</option><option value="300">5 minutes</option>
                      </select>
                    </label>
                    <label>
                      <span>Fee decay method</span>
                      <select value={selections[item.tier].decayMode} disabled={Boolean(result) || Boolean(busy)} onChange={(event) => updateSelection(item.tier, 'decayMode', event.target.value)}>
                        <option value="exponential">Exponential</option><option value="linear">Linear</option>
                      </select>
                    </label>
                    <label>
                      <span>Ending anti-sniper fee cap (%)</span>
                      <input type="number" inputMode="decimal" min="1" max="5" step="0.01" value={selections[item.tier].endingFeePercent} disabled={Boolean(result) || Boolean(busy)} onChange={(event) => updateSelection(item.tier, 'endingFeePercent', event.target.value)} />
                      <small>The starting fee remains 99%; the actual SDK ending fee is checked against this cap.</small>
                    </label>
                  </div>
                  {result ? (
                    <div className="wl-mainnet-complete">
                      <strong>TITAN INITIALIZED · SETUP CLOSED</strong>
                      <span>Finalized on Solana Mainnet on {MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.initializedAtNairobi} ({MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.initializedAtUtc} UTC).</span>
                      <span>{titanVerified ? 'Live Mainnet RPC has verified this exact PoolConfig address and partner ownership.' : discoveryState === 'unavailable' ? 'The finalized transaction receipt is recorded, but live RPC could not currently verify the exact account. Setup remains permanently locked; do not create another config.' : 'Checking the recorded PoolConfig against live Mainnet RPC…'}</span>
                      <span>{result.profile.totalTokenSupply.toLocaleString('en-US')} tokens · {result.profile.tokenDecimals} decimals · {result.profile.antiSniper.decayMode} · {result.profile.antiSniper.durationSeconds / 60} min · {titanVerified ? 'actual terminal fee ' + (result.profile.antiSniper.actualEndingFeeBps / 100).toFixed(2) + '%' : 'selected ending-fee cap ' + MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.profile.endingFeeCapPercent + '%'}</span>
                      <code>{MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.configAddress}</code>
                      <a href={'https://explorer.solana.com/tx/' + MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.signature + '?cluster=mainnet-beta'} target="_blank" rel="noreferrer">View finalized Titan transaction</a>
                      <details className="wl-mainnet-expense-details">
                        <summary>View itemized Titan initialization expenses</summary>
                        <div className="wl-mainnet-expense-rows">
                          <div><span>PoolConfig rent-exempt deposit</span><strong>{MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.expenses.poolConfigRentSol} SOL</strong></div>
                          <div><span>Solana network fee</span><strong>{MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.expenses.networkFeeSol} SOL</strong></div>
                          <div className="wl-mainnet-expense-total"><span>Total actually paid</span><strong>{MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.expenses.totalSol} SOL · {MAINNET_PARTNER_INITIALIZATION_HISTORY.titan.approximateUsdAtConfirmation}</strong></div>
                          <p>The separate 0.01 SOL creator pool-creation fee was not charged for this PoolConfig initialization; it applies only when a creator creates a new token pool.</p>
                        </div>
                      </details>
                      <button className="wl-mainnet-prepare wl-mainnet-initialized-button" type="button" disabled aria-disabled="true">Titan initialized</button>
                    </div>
                  ) : draft ? (
                    <div className="wl-mainnet-quote">
                      <div><span>Token supply</span><strong>{draft.profile.totalTokenSupply.toLocaleString('en-US')}</strong></div>
                      <div><span>Base-token decimals</span><strong>{draft.profile.tokenDecimals}</strong></div>
                      <div><span>Anti-sniper schedule</span><strong>99% → {(draft.profile.antiSniper.actualEndingFeeBps / 100).toFixed(2)}% · {draft.profile.antiSniper.durationSeconds / 60} min · {draft.profile.antiSniper.decayMode}</strong></div>
                      <div><span>Leftover token receiver</span><strong>{short(draft.payer)}</strong></div>
                      <div><span>Post-migration LP allocation</span><strong>50% partner-locked / 50% creator-locked</strong></div>
                      <div><span>PoolConfig rent</span><strong>{draft.rentSol} SOL</strong></div>
                      <div><span>Network transaction fee</span><strong>{draft.transactionFeeSol} SOL</strong></div>
                      <div><span>Total debit now</span><strong>{draft.totalDebitSol} SOL</strong></div>
                      <div><span>Current wallet balance</span><strong>{draft.payerBalanceSol} SOL</strong></div>
                      <div><span>Required signatures</span><strong>{draft.requiredTransactionSignatures}</strong></div>
                      <p>The separate 0.01 SOL token-pool creation fee is not charged during this PoolConfig initialization; it is charged only when a creator creates a token pool. No priority fee is added.</p>
                      <button type="button" onClick={() => void submit(item.tier)} disabled={Boolean(busy) || !walletMatches}>
                        {busy === item.tier ? 'Waiting for wallet approval…' : 'Review & confirm in wallet'}
                      </button>
                      <button className="wl-mainnet-secondary" type="button" onClick={() => {
                        discardWelpMainnetConfigDraft(draft);
                        delete draftRef.current[item.tier];
                        setDrafts((current) => ({ ...current, [item.tier]: undefined }));
                        setMessage('Prepared ' + item.name + ' transaction discarded. No SOL was sent.');
                      }} disabled={Boolean(busy)}>Cancel prepared transaction</button>
                    </div>
                  ) : (
                    <button className="wl-mainnet-prepare wl-mainnet-initialized-button" type="button" onClick={() => void prepare(item.tier)} disabled aria-disabled="true">Titan initialized</button>
                  )}
                </article>
              );
            })}
          </div>
        </>
      )}

      {connected && walletMatches ? (
        <p className="wl-mainnet-message" role="status">Your wallet is connected. Both Blitz and Titan are initialized and permanently locked. No partner PoolConfig setup transaction or approval remains.</p>
      ) : null}
      {message ? <p className="wl-mainnet-message" role="status" aria-live="polite">{message}</p> : null}
      {error ? <p className="wl-mainnet-error" role="alert">{error}</p> : null}
      <p className="wl-mainnet-safety">Both partner-owned PoolConfigs are finalized and permanently closed to repeat initialization. Blitz and Titan receipts, transaction links and actual expenses are recorded above. This page cannot prepare or submit another partner setup transaction. The Mainnet setup payer, fee claimer and leftover receiver are the configured WELP partner wallet. Creator token launches are separate and use Launch a token. Mainnet DBC buys and sells are enabled on the trade desk for verified, non-graduated WELP pools. Original creators can claim eligible DBC fees for verified, non-migrated WELP pools; general partner claims remain restricted to the exact single-pool admin pilot. WELP DBC PoolConfigs select DAMM v2 and encode a 50% partner / 50% creator permanent-lock allocation target. This describes configuration, not a migrated DAMM v2 position. Meteora’s published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools; WELP Blitz/Titan use 14.617236932 / 30.995538807 SOL, so that standard rule does not establish automatic migration. Other conditional keeper eligibility is not verified for these pools. WELP’s own manual migration submission and integrated DAMM v2 position-fee claims remain disabled pending separate implementation and on-chain position/escrow verification.</p>
    </section>
  );
}
