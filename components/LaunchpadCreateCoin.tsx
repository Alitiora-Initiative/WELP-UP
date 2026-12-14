'use client';

import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import { ArrowUpRight, CheckCircle2, FileImage, LockKeyhole, UploadCloud } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import './launchpad-studio.css';

type UploadResult = { state: string; imageUri: string; metadataUri: string };

export function LaunchpadCreateCoin() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [description, setDescription] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [website, setWebsite] = useState('');
  const [initialBuy, setInitialBuy] = useState('0');
  const [tier, setTier] = useState<'blitz' | 'titan'>('blitz');
  const [tokenSupply, setTokenSupply] = useState('1000000000');
  const [tokenDecimals, setTokenDecimals] = useState('6');
  const [uploading, setUploading] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [pinned, setPinned] = useState<UploadResult | null>(null);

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
        <div><div className="wl-studio-eyebrow">WELP UP / CREATOR STUDIO</div><h1>Prepare your <span>coin identity.</span></h1><p>Add your token name, ticker, logo and optional community links, then publish the metadata to public IPFS. This step prepares metadata only; it does not create a DBC pool.</p></div>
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
              aria-label="Choose a token logo"
              aria-describedby="wl-logo-help"
              onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') fileInput.current?.click(); }}
            >
              {preview ? <Image src={preview} alt="Token logo preview" width={56} height={56} unoptimized /> : <UploadCloud size={27} />}
              <strong>{file ? file.name : 'Choose a token logo'}</strong>
              <span id="wl-logo-help">PNG, JPG, WEBP or GIF · Maximum 5 MB</span>
              <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(event) => chooseFile(event.target.files?.[0] ?? null)} />
            </div>
            <div className="wl-studio-fields">
              <label><span>Token name</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={32} required placeholder="Your coin name" /></label>
              <label><span>Ticker (up to 10 characters)</span><input value={symbol} onChange={(event) => setSymbol(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))} maxLength={10} required placeholder="TICKER" /></label>
              <label className="is-wide"><span>Description (up to 500 characters)</span><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} required rows={4} placeholder="What is this coin about?" /></label>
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
            <div className="wl-studio-panel-head"><div><span>03 / CURVE PROFILE</span><h2>Choose a launch tier</h2></div><LockKeyhole size={18} /></div>
            <div className="wl-studio-fields">
              <label><span>Launch tier</span><select value={tier} onChange={(event) => { const next = event.target.value as 'blitz' | 'titan'; setTier(next); if (next === 'titan') setTokenSupply('1000000000'); }}><option value="blitz">Blitz · custom supply up to 1B</option><option value="titan">Titan · fixed 1B supply</option></select></label>
              <label><span>Base-token decimals</span><select value={tokenDecimals} onChange={(event) => setTokenDecimals(event.target.value)}><option value="6">6 decimals</option><option value="7">7 decimals</option><option value="8">8 decimals</option><option value="9">9 decimals</option></select></label>
              <label className="is-wide"><span>Whole-token supply</span><input type="number" inputMode="numeric" min="1" max="1000000000" step="1" value={tokenSupply} disabled={tier === 'titan'} onChange={(event) => setTokenSupply(event.target.value)} /><small>{tier === 'titan' ? 'Titan always uses exactly 1,000,000,000 tokens.' : 'Blitz accepts a positive whole-token supply up to 1,000,000,000.'}</small></label>
            </div>
            <div className="wl-cost-summary">
              <div><span>Initial FDV target</span><b>{tier === 'blitz' ? '18 SOL' : '28 SOL'}</b></div>
              <div><span>Migration FDV target</span><b>{tier === 'blitz' ? '35 SOL' : '85 SOL'}</b></div>
              <div><span>Quote reserve to graduate</span><b>{tier === 'blitz' ? '14.617236932 SOL' : '30.995538807 SOL'}</b></div>
              <div><span>SDK migration supply share</span><b>{tier === 'blitz' ? '41.7635%' : '36.4653%'}</b></div>
              <div><span>Curve-sale supply share</span><b>{tier === 'blitz' ? '58.2365%' : '63.5347%'}</b></div>
              <p>Meteora DBC supports 6–9 base decimals only. Each distinct supply/decimal selection needs a matching immutable PoolConfig and its own rent estimate. This is a preview; it does not create a config, mint or pool.</p>
            </div>
          </section>

          <section className="wl-studio-panel">
            <div className="wl-studio-panel-head"><div><span>04 / OPTIONAL FIRST BUY</span><h2>First-buy preference</h2></div><LockKeyhole size={18} /></div>
            <label className="wl-initial-buy"><span>Optional initial buy (SOL)</span><input value={initialBuy} onChange={(event) => setInitialBuy(event.target.value)} inputMode="decimal" pattern="(?:0|[1-9][0-9]*)(?:\.[0-9]{1,9})?" /><small>Planning value only. Atomic create-and-buy is not active in this release.</small></label>
            <div className="wl-cost-summary">
              <div><span>Token supply target</span><b>{Number(tokenSupply || 0).toLocaleString('en-US')}</b></div>
              <div><span>Decimals target</span><b>{tokenDecimals}</b></div>
              <div><span>Pool creation fee target</span><b>0.01 SOL</b></div>
              <div><span>Network rent estimate</span><b>~0.015 SOL</b></div>
              <p>These are estimates only. The matching tier/supply/decimal PoolConfig must be verified first, and actual account rent and fees must be read before wallet approval.</p>
            </div>
          </section>

          {error ? <div className="wl-studio-error" role="alert">{error}</div> : null}
          <button className="wl-pin-button" type="submit" disabled={uploading || !file || !name.trim() || !symbol.trim() || !description.trim()}>
            {uploading ? (uploadStage || 'Uploading…') : 'Pin image and metadata'} <UploadCloud size={15} />
          </button>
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
              <div><dt>Fee schedule target</dt><dd>20% → 100 bps floor / 120 slots</dd></div>
              <div><dt>LP allocation target</dt><dd>50% creator / 50% partner</dd></div>
            </dl>
            <p>The SDK calculates a 246/10,000 reduction factor for the 1.00% ending target. This produces about 1.0068% in the raw fixed-point numerator, which Meteora&apos;s whole-basis-point conversion floors to 100 bps. Targets are preview-only until the selected PoolConfig is decoded from Meteora and its curve, threshold, fees and DAMM v2 lock settings are verified.</p>
          </section>

          <section className="wl-studio-panel wl-studio-result">
            <div className="wl-studio-panel-head"><div><span>METADATA RESULT</span><h2>Public IPFS record</h2></div><FileImage size={18} /></div>
            {pinned ? (
              <div className="wl-pinned-result"><CheckCircle2 size={20} /><strong>Metadata pinned</strong><small>Image</small><code>{pinned.imageUri}</code><small>Metaplex JSON metadata</small><code>{pinned.metadataUri}</code></div>
            ) : <p className="wl-studio-muted">After uploading, the image and metadata JSON will be pinned separately. The metadata URI can then be used by a supported DBC create-pool transaction.</p>}
          </section>

          <div className="wl-studio-lock"><div><strong>Pool creation is not available yet</strong><span>This studio publishes token metadata only. It does not create a Meteora DBC pool or ask your wallet to sign a transaction.</span></div></div>
        </aside>
      </div>
    </main>
  );
}
