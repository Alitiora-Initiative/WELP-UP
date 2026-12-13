'use client';

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Connection } from '@solana/web3.js';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import { client } from '@/components/Providers';
import { ACTIVE_CLUSTER, DEVNET_DBC_CONFIG, getPublicRpcUrl } from '@/src/config/launchpad';
import { buildMeteoraLaunchTransaction, executeMeteoraLaunch } from '@/lib/meteora-dbc-transactions';
import { getMeteoraWalletCapability, getTrustWalletAddress, getTrustWalletSolanaProvider, signAndSendWithTrustWallet, type MeteoraWallet, type MeteoraWalletAccount, type TrustWalletSolanaProvider } from '@/lib/meteora-wallet';
import { ArrowUpRight, CheckCircle2, FileImage, LockKeyhole, UploadCloud } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import './launchpad-studio.css';

type UploadResult = { state: string; imageUri: string; metadataUri: string };

export function LaunchpadCreateCoin() {
  const connected = useConnectedWallet(client);
  const standardWallet = connected?.wallet as unknown as MeteoraWallet | undefined;
  const standardAccount = connected?.account as unknown as MeteoraWalletAccount | undefined;
  const standardAddress = connected?.account.address ?? '';
  const chain = ACTIVE_CLUSTER === 'devnet' ? 'solana:devnet' : 'solana:mainnet';
  const standardCapability = getMeteoraWalletCapability(standardWallet, standardAccount, chain);
  const [trustProvider, setTrustProvider] = useState<TrustWalletSolanaProvider | null>(null);
  const [trustAddress, setTrustAddress] = useState('');
  const [connectingTrust, setConnectingTrust] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState('');
  const [launchResult, setLaunchResult] = useState<{ mint: string; pool: string; signature: string } | null>(null);
  const activeWalletAddress = standardAddress || trustAddress;
  const canSign = (standardCapability.supported && Boolean(standardWallet && standardAccount))
    || (Boolean(trustProvider?.signTransaction) && Boolean(trustAddress));
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [website, setWebsite] = useState('');
  const [initialBuy, setInitialBuy] = useState('0.01');
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [pinned, setPinned] = useState<UploadResult | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const provider = getTrustWalletSolanaProvider();
      setTrustProvider(provider);
      setTrustAddress(getTrustWalletAddress(provider));
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function connectTrustWallet() {
    setLaunchError('');
    setConnectingTrust(true);
    try {
      const provider = getTrustWalletSolanaProvider();
      if (!provider?.connect) throw new Error('Open WELP UP in Trust Wallet’s iOS DApp browser to connect.');
      const result = await provider.connect();
      const address = result.publicKey ? (typeof result.publicKey === 'string' ? result.publicKey : result.publicKey.toBase58()) : getTrustWalletAddress(provider);
      if (!address) throw new Error('Trust Wallet did not return a Solana account address.');
      setTrustProvider(provider);
      setTrustAddress(address);
    } catch (caught) {
      setLaunchError(caught instanceof Error ? caught.message : 'Trust Wallet connection failed.');
    } finally {
      setConnectingTrust(false);
    }
  }

  async function launchOnMeteora() {
    setLaunchError('');
    setLaunchResult(null);
    if (!pinned?.metadataUri) {
      setLaunchError('Pin the token image and metadata before creating the DBC pool.');
      return;
    }
    if (ACTIVE_CLUSTER !== 'devnet' || !DEVNET_DBC_CONFIG.trim()) {
      setLaunchError('No verified Devnet DBC PoolConfig is configured yet. Launch signing remains unavailable until the live Devnet config is created and verified.');
      return;
    }
    if (!activeWalletAddress || !canSign) {
      setLaunchError('Connect a Devnet Wallet Standard account or Trust Wallet account with legacy transaction signing.');
      return;
    }
    setLaunching(true);
    let prepared: Awaited<ReturnType<typeof buildMeteoraLaunchTransaction>> | null = null;
    try {
      const connection = new Connection(getPublicRpcUrl('devnet'), 'confirmed');
      prepared = await buildMeteoraLaunchTransaction({
        connection,
        configAddress: DEVNET_DBC_CONFIG,
        payerAddress: activeWalletAddress,
        name,
        symbol,
        metadataUri: pinned.metadataUri,
        firstBuySol: initialBuy,
        slippageBps: 500,
      });
      // buildMeteoraLaunchTransaction attaches a fresh blockhash, partial-signs
      // the mint Keypair and simulates the exact message before opening a wallet prompt.
      if (standardCapability.supported && standardWallet && standardAccount) {
        const result = await executeMeteoraLaunch({ connection, wallet: standardWallet, account: standardAccount, chain, prepared });
        setLaunchResult(result);
      } else if (trustProvider?.signTransaction && trustAddress === activeWalletAddress) {
        const signature = await signAndSendWithTrustWallet({
          connection,
          provider: trustProvider,
          expectedAddress: trustAddress,
          transaction: prepared.transaction,
          lastValidBlockHeight: prepared.lastValidBlockHeight,
        });
        const verifiedPool = await prepared.client.state.getPool(prepared.poolAddress);
        if (!verifiedPool || !verifiedPool.poolState.baseMint.equals(prepared.baseMint.publicKey)) {
          throw new Error('The launch transaction confirmed but the resulting DBC pool could not be verified from Devnet RPC.');
        }
        setLaunchResult({ mint: prepared.baseMint.publicKey.toBase58(), pool: prepared.poolAddress.toBase58(), signature });
      } else {
        throw new Error('The connected wallet does not expose a supported legacy signing method.');
      }
    } catch (caught) {
      setLaunchError(caught instanceof Error ? caught.message : 'The Meteora launch failed.');
    } finally {
      prepared?.baseMint.secretKey.fill(0);
      setLaunching(false);
    }
  }

  function chooseFile(selected: File | null) {
    setError('');
    setPinned(null);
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

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    chooseFile(event.dataTransfer.files?.[0] ?? null);
  }

  async function pinMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setPinned(null);
    if (!file) {
      setError('Choose a token logo before pinning metadata.');
      return;
    }
    setUploading(true);
    try {
      const details = {
        name,
        symbol,
        description,
        twitter,
        telegram,
        website,
      };
      setUploadStage('Requesting a restricted Pinata upload URL…');
      const headerBytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
      const imageHeaderHex = Array.from(headerBytes, (value) => value.toString(16).padStart(2, '0')).join('');
      const authorizeResponse = await fetch('/api/upload-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'sign-image',
          ...details,
          imageSize: file.size,
          imageMimeType: file.type,
          imageHeaderHex,
        }),
      });
      const authorization = await authorizeResponse.json() as { uploadUrl?: string; error?: string };
      if (!authorizeResponse.ok || !authorization.uploadUrl) {
        throw new Error(authorization.error || 'Pinata did not authorize the image upload.');
      }

      setUploadStage('Uploading image directly to Pinata…');
      const imageForm = new FormData();
      imageForm.set('network', 'public');
      imageForm.set('name', 'welpup-token-image');
      const fileExtension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
      imageForm.append('file', file, 'welpup-token-image.' + fileExtension);
      const imageResponse = await fetch(authorization.uploadUrl, {
        method: 'POST',
        body: imageForm,
      });
      const imagePayload = await imageResponse.json().catch(() => null) as { data?: { cid?: string }; error?: string } | null;
      const imageCid = imagePayload?.data?.cid;
      if (!imageResponse.ok || typeof imageCid !== 'string') {
        throw new Error(imagePayload?.error || 'Pinata image upload failed.');
      }

      setUploadStage('Pinning Metaplex metadata JSON…');
      const completeResponse = await fetch('/api/upload-metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'complete',
          ...details,
          imageCid,
          imageMimeType: file.type,
        }),
      });
      const result = await completeResponse.json() as UploadResult & { error?: string };
      if (!completeResponse.ok || !result.metadataUri) {
        throw new Error(result.error || 'Metaplex metadata JSON could not be pinned.');
      }
      setPinned(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Metadata upload failed.');
    } finally {
      setUploading(false);
      setUploadStage('');
    }
  }

  return (
    <main className="wl-studio-page">
      <div className="wl-studio-head">
        <div><div className="wl-studio-eyebrow">WELP UP / CREATOR STUDIO</div><h1>Create your <span>coin identity.</span></h1><p>Prepare token metadata, then create a Meteora DBC pool with an optional atomic first buy. The connected Devnet wallet signs only after the configured PoolConfig is verified and the exact transaction simulates.</p></div>
        <Link href="/" className="wl-studio-back">View live pools <ArrowUpRight size={14} /></Link>
      </div>

      <div className="wl-studio-grid">
        <form className="wl-studio-form" onSubmit={pinMetadata}>
          <section className="wl-studio-panel">
            <div className="wl-studio-panel-head"><div><span>01 / TOKEN IDENTITY</span><h2>Tell the story</h2></div><FileImage size={18} /></div>
            <div
              className={'wl-upload-zone' + (dragging ? ' is-dragging' : '')}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInput.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') fileInput.current?.click(); }}
            >
              {preview ? <Image src={preview} alt="Token logo preview" width={56} height={56} unoptimized /> : <UploadCloud size={27} />}
              <strong>{file ? file.name : 'Drop your token logo here'}</strong>
              <span>PNG / JPG / WEBP / GIF · Maximum 5 MB</span>
              <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
            </div>
            <div className="wl-studio-fields">
              <label><span>Token name</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={32} required placeholder="Your coin name" /></label>
              <label><span>Ticker</span><input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} maxLength={10} required placeholder="TICKER" /></label>
              <label className="is-wide"><span>Description</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} required rows={4} placeholder="What is this coin about?" /></label>
            </div>
          </section>

          <section className="wl-studio-panel">
            <div className="wl-studio-panel-head"><div><span>02 / COMMUNITY</span><h2>Social links</h2></div><ArrowUpRight size={18} /></div>
            <div className="wl-studio-fields">
              <label><span>X / Twitter</span><input value={twitter} onChange={(event) => setTwitter(event.target.value)} type="url" placeholder="https://x.com/..." /></label>
              <label><span>Telegram</span><input value={telegram} onChange={(event) => setTelegram(event.target.value)} type="url" placeholder="https://t.me/..." /></label>
              <label className="is-wide"><span>Website</span><input value={website} onChange={(event) => setWebsite(event.target.value)} type="url" placeholder="https://..." /></label>
            </div>
          </section>

          <section className="wl-studio-panel">
            <div className="wl-studio-panel-head"><div><span>03 / LAUNCH PLAN</span><h2>First-buy preference</h2></div><LockKeyhole size={18} /></div>
            <label className="wl-initial-buy"><span>Optional initial buy (SOL)</span><input value={initialBuy} onChange={(event) => setInitialBuy(event.target.value)} inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,9})?" /><small>This is the SOL amount used for the atomic first buy in the same DBC pool-creation transaction. Enter 0 to create without a first buy.</small></label>
            <div className="wl-cost-summary">
              <div><span>Token supply target</span><b>1,000,000,000</b></div>
              <div><span>Decimals target</span><b>6</b></div>
              <div><span>Pool creation fee target</span><b>0.01 SOL</b></div>
              <div><span>Config rent estimate</span><b>~0.008185 SOL</b></div>
              <p>The pool creation fee is separate from token account rent and transaction fees. Each SDK transaction is simulated against Devnet before the wallet prompt; no server-side private key is used.</p>
            </div>
          </section>

          {error ? <div className="wl-studio-error" role="alert">{error}</div> : null}
          <button className="wl-pin-button" type="submit" disabled={uploading || !file || !name.trim() || !symbol.trim() || !description.trim()}>
            {uploading ? (uploadStage || 'Uploading…') : 'Pin image and metadata'} <UploadCloud size={15} />
          </button>
          {launchError ? <div className="wl-studio-error" role="alert">{launchError}</div> : null}
          <section className="wl-studio-panel" aria-label="Meteora DBC launch signing">
            <div className="wl-studio-panel-head"><div><span>04 / METEORA DBC</span><h2>Create pool + first buy</h2></div><LockKeyhole size={18} /></div>
            <p>{DEVNET_DBC_CONFIG ? 'The configured Devnet PoolConfig is available. Your connected wallet will pay the network costs and sign the SDK-built transaction.' : 'Waiting for a verified Devnet DBC PoolConfig. The launch button stays unavailable until the live Config account is created and recorded in src/config/launchpad.ts.'}</p>
            {!standardAddress && !trustAddress && trustProvider?.connect ? <button type="button" className="wl-pin-button" onClick={() => void connectTrustWallet()} disabled={connectingTrust}>{connectingTrust ? 'Connecting Trust Wallet…' : 'Connect Trust Wallet'}</button> : null}
            <button type="button" className="wl-pin-button" onClick={() => void launchOnMeteora()} disabled={launching || !pinned?.metadataUri || !DEVNET_DBC_CONFIG.trim() || !canSign || ACTIVE_CLUSTER !== 'devnet'}>
              {launching ? 'Building, simulating & awaiting wallet…' : 'Create Meteora DBC pool'} <ArrowUpRight size={15} />
            </button>
            <small>Network: {ACTIVE_CLUSTER.toUpperCase()} · Wallet: {activeWalletAddress ? activeWalletAddress.slice(0, 7) + '…' + activeWalletAddress.slice(-5) : 'Not connected'} · 5% slippage bound.</small>
            {launchResult ? <div className="wl-pinned-result" aria-live="polite"><strong>Devnet pool verified</strong><small>Token mint</small><code>{launchResult.mint}</code><a href={'https://solscan.io/token/' + launchResult.mint + '?cluster=devnet'} target="_blank" rel="noreferrer">View token on Solscan</a><small>Pool</small><code>{launchResult.pool}</code><a href={'https://solscan.io/account/' + launchResult.pool + '?cluster=devnet'} target="_blank" rel="noreferrer">View pool on Solscan</a><small>Launch transaction</small><a href={'https://solscan.io/tx/' + launchResult.signature + '?cluster=devnet'} target="_blank" rel="noreferrer">View transaction</a></div> : null}
          </section>
        </form>

        <aside className="wl-studio-side">
          <section className="wl-studio-panel wl-protocol-card">
            <div className="wl-studio-panel-head"><div><span>PROTOCOL PROFILE</span><h2>DBC launch target</h2></div><CheckCircle2 size={18} /></div>
            <dl>
              <div><dt>Bonding curve</dt><dd>Meteora DBC</dd></div>
              <div><dt>Graduation</dt><dd>DAMM v2</dd></div>
              <div><dt>Quote token</dt><dd>Native SOL / WSOL</dd></div>
              <div><dt>Migration target</dt><dd>35 SOL quote reserve</dd></div>
              <div><dt>Fee schedule target</dt><dd>20% → ~0.9945% / 120 slots</dd></div>
              <div><dt>LP allocation target</dt><dd>50% creator / 50% partner</dd></div>
            </dl>
            <p>The 247 reduction factor over 120 one-slot periods yields approximately 0.9945% at the final period. This is a target schedule; the active on-chain PoolConfig remains the authority for every quote and fee calculation.</p>
          </section>

          <section className="wl-studio-panel wl-studio-result">
            <div className="wl-studio-panel-head"><div><span>METADATA RESULT</span><h2>Public IPFS record</h2></div><FileImage size={18} /></div>
            {pinned ? (
              <div className="wl-pinned-result"><CheckCircle2 size={20} /><strong>Metadata pinned</strong><small>Image</small><code>{pinned.imageUri}</code><small>Metaplex JSON metadata</small><code>{pinned.metadataUri}</code></div>
            ) : <p className="wl-studio-muted">After uploading, the image and metadata JSON will be pinned separately. The metadata URI can then be used by a supported DBC create-pool transaction.</p>}
          </section>

          <div className="wl-studio-lock"><LockKeyhole size={17} /><div><strong>Wallet-controlled execution only</strong><span>WELP builds and simulates the Meteora transaction locally, then asks the connected Wallet Standard or Trust Wallet account to sign. No private key is held by the server.</span></div></div>
        </aside>
      </div>
    </main>
  );
}
