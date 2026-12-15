'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, LogOut, Wallet, X } from 'lucide-react';
import { useConnect, useConnectedWallet, useDisconnect, useWallets } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';

const ACTIVE_CHAIN = ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
const ACTIVE_NETWORK_LABEL = ACTIVE_CLUSTER === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';

type MobileWalletId = 'trust' | 'phantom' | 'solflare' | 'metamask' | 'backpack';

function walletIdFromName(name: string): MobileWalletId | null {
  const normalized = name.toLowerCase();
  if (normalized.includes('trust')) return 'trust';
  if (normalized.includes('phantom')) return 'phantom';
  if (normalized.includes('solflare')) return 'solflare';
  if (normalized.includes('metamask')) return 'metamask';
  if (normalized.includes('backpack')) return 'backpack';
  return null;
}

function clearWalletConnectIntent(url: URL) {
  url.searchParams.delete('welp_wallet_connect');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}

export function WalletConnectionControl() {
  const connected = useConnectedWallet(client);
  const discoveredWallets = useWallets(client);
  const wallets = discoveredWallets.filter((wallet) => wallet.chains.includes(ACTIVE_CHAIN));
  const trustWalletMainnetOnly = discoveredWallets.some((wallet) =>
    wallet.name.toLowerCase().includes('trust')
    && wallet.chains.includes('solana:mainnet')
    && !wallet.chains.includes(ACTIVE_CHAIN),
  );
  const connect = useConnect(client);
  const connectDispatch = connect.dispatch;
  const connectIsRunning = connect.isRunning;
  const disconnect = useDisconnect(client);
  const disconnectDispatch = disconnect.dispatch;
  const disconnectIsRunning = disconnect.isRunning;
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const connectionIntentAttempted = useRef(false);
  const connectError = connect.error instanceof Error
    ? connect.error.message
    : disconnect.error instanceof Error
      ? disconnect.error.message
      : '';


  // Wallet Standard handles injected browser wallets. A mobile handoff carries
  // a one-time intent so the wallet's in-app browser can request connection
  // approval as soon as its Solana provider becomes available.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const requested = url.searchParams.get('welp_wallet_connect') as MobileWalletId | null;
    if (!requested) return;

    if (connected) {
      clearWalletConnectIntent(url);
      return;
    }
    if (connectIsRunning || connectionIntentAttempted.current) return;

    const matchingWallet = wallets.find((wallet) => walletIdFromName(wallet.name) === requested);
    if (!matchingWallet) return;

    connectionIntentAttempted.current = true;
    clearWalletConnectIntent(url);
    connectDispatch(matchingWallet);
  }, [wallets, connected, connectIsRunning, connectDispatch]);

  useEffect(() => {
    if (!pickerOpen) return;
    const dismiss = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setPickerOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPickerOpen(false);
    };
    document.addEventListener('mousedown', dismiss);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', dismiss);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [pickerOpen]);

  function openInMobileWallet(wallet: MobileWalletId) {
    const destination = new URL(window.location.href);
    destination.searchParams.set('welp_wallet_connect', wallet);
    const appUrl = destination.toString();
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
        const dappUrl = destination.host + destination.pathname + destination.search + destination.hash;
        deepLink = 'https://link.metamask.io/dapp/' + encodeURIComponent(dappUrl);
        break;
      }
      case 'backpack':
        deepLink = `https://backpack.app/ul/v1/browse/${encodedUrl}?ref=${encodedOrigin}`;
        break;
    }

    window.location.assign(deepLink);
  }

  function connectWallet(wallet: (typeof wallets)[number]) {
    setPickerOpen(false);
    connectDispatch(wallet);
  }

  if (connected) {
    const address = connected.account.address;
    const shortAddress = `${address.slice(0, 4)}…${address.slice(-4)}`;

    return (
      <div className="connect-wrap" aria-label={`Wallet connected on ${ACTIVE_NETWORK_LABEL}`}>
        <div className="wallet-connected">
          <span className="wallet-pip" />
          <span className="wallet-name">{connected.wallet.name}</span>
          <span className="wallet-address" title={address}>{shortAddress}</span>
          <button
            className="icon-button"
            type="button"
            onClick={() => disconnectDispatch()}
            disabled={disconnectIsRunning}
            aria-label={`Disconnect ${connected.wallet.name}`}
            title="Disconnect wallet"
          >
            <LogOut size={13} />
          </button>
        </div>
      {connectError ? <span className="wallet-connect-error" role="alert" aria-live="polite">{connectError}</span> : null}
      </div>
    );
  }

  return (
    <div className="wallet-connect-control" ref={pickerRef}>
      <div className="connect-wrap">
        <button
          className="connect-button"
          type="button"
          onClick={() => setPickerOpen((open) => !open)}
          disabled={connectIsRunning}
          aria-label="Choose a Solana wallet"
          aria-expanded={pickerOpen}
          aria-controls="welp-wallet-picker"
        >
          <Wallet size={15} />
          {connectIsRunning ? 'Connecting…' : 'Connect wallet'}
          <ChevronDown size={13} />
        </button>
        {pickerOpen ? (
          <div className="wallet-picker" id="welp-wallet-picker" role="dialog" aria-label="Available Solana wallets">
            <div className="wallet-picker-heading">
              <span>AVAILABLE SOLANA WALLETS</span>
              <button type="button" onClick={() => setPickerOpen(false)} aria-label="Close wallet picker">
                <X size={14} />
              </button>
            </div>
            {wallets.length ? (
              <div className="wallet-picker-list">
                {wallets.map((wallet) => (
                  <button
                    className="wallet-picker-option"
                    key={wallet.name}
                    type="button"
                    onClick={() => connectWallet(wallet)}
                    disabled={connectIsRunning}
                  >
                    {wallet.icon.startsWith('data:image/') ? (
                      // Wallet Standard only exposes data-image icons here.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={wallet.icon} alt="" width={24} height={24} />
                    ) : <span className="wallet-picker-glyph"><Wallet size={15} /></span>}
                    <span>{wallet.name}</span>
                    <small>{ACTIVE_NETWORK_LABEL}</small>
                  </button>
                ))}
              </div>
            ) : (
              <>
                {trustWalletMainnetOnly ? (
                  <p className="wallet-picker-empty wallet-picker-network-note">
                    Trust Wallet is detected, but its current Solana provider advertises Mainnet, not Devnet. WELP creator launches are still Devnet-only, so Trust Wallet cannot approve those test transactions. Use a Devnet-compatible wallet for creator launches. The separate Mainnet PoolConfig approval is on Rewards.
                  </p>
                ) : (
                  <p className="wallet-picker-empty">
                    No wallet supporting {ACTIVE_NETWORK_LABEL} is currently available in this browser. On iPhone, open WELP inside the wallet app, or use a Solana wallet that supports the selected network.
                  </p>
                )}
                <p className="wallet-picker-empty wallet-picker-handoff-note">
                  On phones, these verified wallet links open WELP inside each wallet&apos;s browser. WELP then requests wallet connection approval; transaction approval remains separate.
                </p>
              </>
            )}
            <div className="wallet-mobile-links" aria-label="Open WELP in a mobile wallet">
              <button type="button" onClick={() => openInMobileWallet('phantom')}>Phantom <ExternalLink size={13} /></button>
              <button type="button" onClick={() => openInMobileWallet('solflare')}>Solflare <ExternalLink size={13} /></button>
              <button type="button" onClick={() => openInMobileWallet('trust')}>Trust Wallet <ExternalLink size={13} /></button>
              <button type="button" onClick={() => openInMobileWallet('metamask')}>MetaMask <ExternalLink size={13} /></button>
              <button type="button" onClick={() => openInMobileWallet('backpack')}>Backpack <ExternalLink size={13} /></button>
            </div>
            <p className="wallet-picker-note">
              Wallets are discovered from this browser. WELP does not request seed phrases or private keys.
            </p>
          </div>
        ) : null}
      </div>
      {connectError ? <span className="wallet-connect-error" role="alert">{connectError}</span> : null}
    </div>
  );
}
