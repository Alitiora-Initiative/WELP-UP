'use client';

import { useEffect, useState } from 'react';
import { Activity, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import './devnet-evidence.css';

type Certification = {
  status: 'passed';
  network: 'devnet';
  certifiedAt: string;
  poolConfigAddress: string;
  payerAddress: string;
  token: { name: string; symbol: string; mint: string };
  poolAddress: string;
  titanPoolConfigAddress?: string;
  titanPoolAddress?: string;
  titanToken?: { name: string; symbol: string; mint: string };
  transactions: {
    configCreation: string | null;
    titanConfigCreation?: string | null;
    createPoolAndFirstBuy: string;
    followUpBuy: string;
    sell: string;
    partnerFeeClaim: string;
    creatorFeeClaim: string;
    titanCreatePoolAndFirstBuy?: string;
    titanFollowUpBuy?: string;
    titanSell?: string;
    titanPartnerFeeClaim?: string;
    titanCreatorFeeClaim?: string;
  };
  migrationSubmitted: false;
};

type Archive = { schemaVersion: 1; certifications: Certification[] };

function isAddress(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value);
}

function isSignature(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(value);
}

function isCertification(value: unknown): value is Certification {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<Certification>;
  const token = record.token;
  const tx = record.transactions;
  return record.status === 'passed'
    && record.network === 'devnet'
    && typeof record.certifiedAt === 'string'
    && isAddress(record.poolConfigAddress)
    && isAddress(record.payerAddress)
    && isAddress(record.poolAddress)
    && Boolean(token && typeof token.name === 'string' && typeof token.symbol === 'string' && isAddress(token.mint))
    && Boolean(tx
      && (tx.configCreation === null || isSignature(tx.configCreation))
      && isSignature(tx.createPoolAndFirstBuy)
      && isSignature(tx.followUpBuy)
      && isSignature(tx.sell)
      && isSignature(tx.partnerFeeClaim)
      && isSignature(tx.creatorFeeClaim))
    && record.migrationSubmitted === false;
}

function shortAddress(value: string) {
  return value.length > 16 ? value.slice(0, 7) + '…' + value.slice(-6) : value;
}

function accountUrl(address: string) {
  return 'https://solscan.io/account/' + encodeURIComponent(address) + '?cluster=devnet';
}

function transactionUrl(signature: string) {
  return 'https://solscan.io/tx/' + encodeURIComponent(signature) + '?cluster=devnet';
}

function EvidenceGroup({ title, items }: { title: string; items: Array<{ label: string; value: string; url: string }> }) {
  if (!items.length) return null;
  return (
    <section className="wl-evidence-group">
      <h3>{title}</h3>
      <div className="wl-evidence-links">
        {items.map((item) => (
          <a key={item.label} href={item.url} target="_blank" rel="noreferrer">
            <span><strong>{item.label}</strong><code>{shortAddress(item.value)}</code></span>
            <ExternalLink size={15} aria-hidden="true" />
          </a>
        ))}
      </div>
    </section>
  );
}

function CertificationCard({ record }: { record: Certification }) {
  const blitzLinks = [
    { label: 'Token mint', value: record.token.mint, url: accountUrl(record.token.mint) },
    { label: 'DBC pool', value: record.poolAddress, url: accountUrl(record.poolAddress) },
    { label: 'PoolConfig', value: record.poolConfigAddress, url: accountUrl(record.poolConfigAddress) },
  ];
  const blitzLifecycle = [
    { label: 'Create pool + first buy', value: record.transactions.createPoolAndFirstBuy, url: transactionUrl(record.transactions.createPoolAndFirstBuy) },
    { label: 'Follow-up buy', value: record.transactions.followUpBuy, url: transactionUrl(record.transactions.followUpBuy) },
    { label: 'Sell', value: record.transactions.sell, url: transactionUrl(record.transactions.sell) },
  ];
  const blitzClaims = [
    { label: 'Partner fee claim', value: record.transactions.partnerFeeClaim, url: transactionUrl(record.transactions.partnerFeeClaim) },
    { label: 'Creator fee claim', value: record.transactions.creatorFeeClaim, url: transactionUrl(record.transactions.creatorFeeClaim) },
  ];
  const titanAccounts = record.titanToken && record.titanPoolAddress ? [
    { label: 'Titan token mint', value: record.titanToken.mint, url: accountUrl(record.titanToken.mint) },
    { label: 'Titan DBC pool', value: record.titanPoolAddress, url: accountUrl(record.titanPoolAddress) },
    ...(record.titanPoolConfigAddress ? [{ label: 'Titan PoolConfig', value: record.titanPoolConfigAddress, url: accountUrl(record.titanPoolConfigAddress) }] : []),
  ] : [];
  const titanTransactions = [
    ...(record.transactions.titanCreatePoolAndFirstBuy ? [{ label: 'Titan create pool + first buy', value: record.transactions.titanCreatePoolAndFirstBuy, url: transactionUrl(record.transactions.titanCreatePoolAndFirstBuy) }] : []),
    ...(record.transactions.titanFollowUpBuy ? [{ label: 'Titan follow-up buy', value: record.transactions.titanFollowUpBuy, url: transactionUrl(record.transactions.titanFollowUpBuy) }] : []),
    ...(record.transactions.titanSell ? [{ label: 'Titan sell', value: record.transactions.titanSell, url: transactionUrl(record.transactions.titanSell) }] : []),
    ...(record.transactions.titanPartnerFeeClaim ? [{ label: 'Titan partner fee claim', value: record.transactions.titanPartnerFeeClaim, url: transactionUrl(record.transactions.titanPartnerFeeClaim) }] : []),
    ...(record.transactions.titanCreatorFeeClaim ? [{ label: 'Titan creator fee claim', value: record.transactions.titanCreatorFeeClaim, url: transactionUrl(record.transactions.titanCreatorFeeClaim) }] : []),
  ];

  return (
    <article className="wl-evidence-card">
      <header className="wl-evidence-card-head">
        <div>
          <span className="wl-evidence-kicker">DEVNET · TEST ONLY</span>
          <h2>{record.token.name}</h2>
          <p>${record.token.symbol} · Stage 1 certification</p>
        </div>
        <span className="wl-evidence-passed"><ShieldCheck size={14} /> Stage 1 passed</span>
      </header>
      <div className="wl-evidence-meta">
        <div><span>Certified</span><strong>{new Date(record.certifiedAt).toLocaleString()}</strong></div>
        <div><span>Network</span><strong>Solana Devnet</strong></div>
        <div><span>Migration submission</span><strong>Not submitted</strong></div>
      </div>
      <div className="wl-evidence-groups">
        <EvidenceGroup title="Blitz token and configuration" items={blitzLinks} />
        <EvidenceGroup title="Blitz launch and trading" items={blitzLifecycle} />
        <EvidenceGroup title="Blitz fee claims" items={blitzClaims} />
        {titanAccounts.length ? <EvidenceGroup title="Titan token and configuration" items={titanAccounts} /> : null}
        {titanTransactions.length ? <EvidenceGroup title="Titan lifecycle and fee claims" items={titanTransactions} /> : null}
      </div>
      <p className="wl-evidence-disclaimer">
        These records demonstrate the archived Devnet test lifecycle only. Devnet assets have no Mainnet status or assumed monetary value. DAMM v2 migration was build-checked but was not submitted; no migrated LP lock is claimed by this certification.
      </p>
    </article>
  );
}

export function LaunchpadDevnetEvidence() {
  const [records, setRecords] = useState<Certification[] | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/launchpad/devnet-certifications.json', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error('The Devnet certification archive is not available right now.');
        return await response.json() as Partial<Archive>;
      })
      .then((archive) => {
        if (archive.schemaVersion !== 1 || !Array.isArray(archive.certifications)) {
          throw new Error('The certification archive has an unsupported format.');
        }
        const verified = archive.certifications.filter(isCertification)
          .sort((a, b) => Date.parse(b.certifiedAt) - Date.parse(a.certifiedAt))
          .slice(0, 20);
        setRecords(verified);
        setLoadError('');
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setRecords([]);
        setLoadError(error instanceof Error ? error.message : 'Could not read the Devnet certification archive.');
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="wl-evidence-page">
      <header className="wl-evidence-page-head">
        <div className="wl-evidence-kicker"><i /> PUBLIC TEST RECORDS</div>
        <h1>Devnet certification records</h1>
        <p>Historical evidence for WELP Blitz and Titan. These records are kept separate from live token discovery so the All Coins page stays focused on actual pools.</p>
      </header>

      <section className="wl-evidence-summary">
        <div className="wl-evidence-summary-icon"><ShieldCheck size={20} /></div>
        <div>
          <strong>Stage 1 lifecycle evidence</strong>
          <p>The archive contains only records written after the required Devnet lifecycle and software checks pass. It is not a Mainnet launch record or a claim that DAMM v2 liquidity has been locked.</p>
        </div>
      </section>

      {records === null ? (
        <div className="wl-evidence-state"><RefreshCw size={18} className="wl-spin" /> Loading certified records…</div>
      ) : loadError ? (
        <div className="wl-evidence-state is-error" role="alert">{loadError}</div>
      ) : records.length ? (
        <section className="wl-evidence-list" aria-label="Devnet certification records">
          {records.map((record) => <CertificationCard key={record.transactions.sell} record={record} />)}
        </section>
      ) : (
        <div className="wl-evidence-state">
          <Activity size={20} />
          <strong>No published certification records</strong>
          <span>The archive will appear after a complete, successful certification workflow. No sample records are generated.</span>
        </div>
      )}
    </main>
  );
}
