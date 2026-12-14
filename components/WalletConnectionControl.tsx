'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ExternalLink, LogOut, Wallet, X } from 'lucide-react';
import { useConnect, useConnectedWallet, useDisconnect, useWallets } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';

const ACTIVE_CHAIN = ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
const ACTIVE_NETWORK_LABEL = ACTIVE_CLUSTER === 'devnet' ? 'Solana Devnet' : 'Solana Mainnet';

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
  const disconnect = useDisconnect(client);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const connectError = connect.error instanceof Error
    ? connect.error.message
    : disconnect.error instanceof Error
      ? disconnect.error.message
      : '';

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

  function openInTrustWallet() {
    const deepLink = new URL('https://link.trustwallet.com/open_url');
    deepLink.searchParams.set('coin_id', '501');
    deepLink.searchParams.set('url', window.location.href);
    window.location.assign(deepLink.toString());
  }

  function connectWallet(wallet: (typeof wallets)[number]) {
    setPickerOpen(false);
    connect.dispatch(wallet);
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
            onClick={() => disconnect.dispatch()}
            disabled={disconnect.isRunning}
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
          disabled={connect.isRunning}
          aria-label="Choose a Solana wallet"
          aria-expanded={pickerOpen}
          aria-controls="welp-wallet-picker"
        >
          <Wallet size={15} />
          {connect.isRunning ? 'Connecting…' : 'Connect wallet'}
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
                    disabled={connect.isRunning}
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
                <button className="wallet-trust-open" type="button" onClick={openInTrustWallet}>
                  Open this page in Trust Wallet <ExternalLink size={14} />
                </button>
              </>
            )}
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
