import Link from 'next/link';
import { ArrowUpRight, Check, ChevronDown, ExternalLink, ShieldCheck } from 'lucide-react';
import archive from '@/public/launchpad/devnet-certifications.json';
import { CopyAddressButton } from '@/components/CopyAddressButton';
import './devnet-evidence.css';

type Certification = (typeof archive.certifications)[number] & {
  certificationRun?: {
    workflow?: string;
    runId?: number;
    sourceCommit?: string;
    conclusion?: string;
  };
  migrationBuilder?: {
    status?: string;
    scope?: string;
    blitz?: { ready?: boolean; instructionCount?: number | null; submitted?: boolean };
    titan?: { ready?: boolean; instructionCount?: number | null; submitted?: boolean };
    notes?: string;
  };
  migrationChecks?: {
    status?: string;
    scope?: string;
    checkedAt?: string;
    workflowRunId?: number;
    sourceCommit?: string;
    existingConfigsReused?: boolean;
    configInitializationAttempted?: boolean;
    poolCreationAttempted?: boolean;
    buySellOrClaimAttempted?: boolean;
    migrationSubmitted?: boolean;
    note?: string;
    tiers?: {
      blitz?: {
        status?: string;
        quoteReserveSol?: string;
        migrationThresholdSol?: string;
        progressBps?: number;
        migrationInstructionCount?: number;
        dbcMigrationInstructionCount?: number;
        signed?: boolean;
        simulated?: boolean;
        migrationSubmitted?: boolean;
      };
      titan?: {
        status?: string;
        quoteReserveSol?: string;
        migrationThresholdSol?: string;
        progressBps?: number;
        migrationInstructionCount?: number;
        dbcMigrationInstructionCount?: number;
        migrationSubmitted?: boolean;
      };
    };
  };
};

type ForcedMigrationTest = {
  status: string;
  network: string;
  tier: string;
  checkedAt: string;
  workflowRunId?: number;
  workflowRunNumber?: number;
  workflowRunUrl?: string;
  maxBuySol: string;
  buySpentSol: string;
  migrationThresholdSol: string;
  finalQuoteReserveSol: string;
  finalProgressBps: number;
  migrationSubmitted: boolean;
  migrationSignature: string;
  permanentLockVerified: boolean;
  poolAddress: string;
  dammV2: {
    dammPoolAddress: string;
    poolExists: boolean;
    positionCount: number;
    permanentLockedLiquidity: string;
    unlockedLiquidity: string;
    vestedLiquidity: string;
    permanentLockObserved: boolean;
    positions: Array<{
      position: string;
      permanentLockedLiquidity: string;
      unlockedLiquidity: string;
      vestedLiquidity: string;
    }>;
  };
};
type EvidenceLink = { label: string; signature: string | null | undefined };

function shorten(value: string) {
  return value.length > 18 ? value.slice(0, 8) + '…' + value.slice(-6) : value;
}

function explorerAccount(address: string) {
  return `https://solscan.io/account/${encodeURIComponent(address)}?cluster=devnet`;
}

function explorerTransaction(signature: string) {
  return `https://solscan.io/tx/${encodeURIComponent(signature)}?cluster=devnet`;
}

function AddressField({ label, value }: { label: string; value: string }) {
  return (
    <div className="evidence-address-field">
      <span>{label}</span>
      <div>
        <code title={value}>{shorten(value)}</code>
        <CopyAddressButton value={value} label={`Copy ${label.toLowerCase()}`} />
      </div>
    </div>
  );
}

function TransactionGroup({ title, links }: { title: string; links: EvidenceLink[] }) {
  const availableLinks = links.filter((link): link is { label: string; signature: string } => Boolean(link.signature));
  if (!availableLinks.length) return null;

  return (
    <details className="evidence-transaction-group">
      <summary><span>{title}</span><span>{availableLinks.length} records <ChevronDown size={15} /></span></summary>
      <div className="evidence-transaction-links">
        {availableLinks.map(({ label, signature }) => (
          <a href={explorerTransaction(signature)} key={label} target="_blank" rel="noreferrer">
            <span>{label}</span><code>{shorten(signature)}</code><ExternalLink size={14} />
          </a>
        ))}
      </div>
    </details>
  );
}

function CertificationCard({ record }: { record: Certification }) {
  const certifiedAt = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(record.certifiedAt));
  const titanEvidence = record.titanToken && record.titanPoolAddress;

  return (
    <article className="evidence-certification-card">
      <header className="evidence-card-heading">
        <div>
          <span className="evidence-kicker">{record.network.toUpperCase()} · TEST ONLY</span>
          <h2>{record.token.name}</h2>
          <p>${record.token.symbol} <span>·</span> Stage 1 test token</p>
        </div>
        <span className="evidence-pass"><Check size={14} /> Stage 1 passed</span>
      </header>

      <div className="evidence-certification-meta">
        <div><span>Certified</span><strong>{certifiedAt} UTC</strong></div>
        <div><span>Network</span><strong>Solana Devnet</strong></div>
        <div><span>Migration</span><strong>{record.migrationBuilder?.status === 'passed' ? 'Builder passed · not submitted' : 'Not submitted'}</strong></div>
        {record.certificationRun?.runId ? (
          <div><span>GitHub run</span><strong>#{record.certificationRun.runId} · {record.certificationRun.conclusion ?? 'recorded'}</strong></div>
        ) : null}
      </div>

      <section className="evidence-address-grid" aria-label="Public on-chain addresses">
        <AddressField label="Blitz mint" value={record.token.mint} />
        <AddressField label="Blitz DBC pool" value={record.poolAddress} />
        <AddressField label="Blitz PoolConfig" value={record.poolConfigAddress} />
        {record.titanToken && record.titanPoolAddress ? (
          <>
            <AddressField label="Titan mint" value={record.titanToken.mint} />
            <AddressField label="Titan DBC pool" value={record.titanPoolAddress} />
            {record.titanPoolConfigAddress ? <AddressField label="Titan PoolConfig" value={record.titanPoolConfigAddress} /> : null}
          </>
        ) : null}
      </section>

      <div className="evidence-explorer-links">
        <a href={explorerAccount(record.token.mint)} target="_blank" rel="noreferrer">Blitz token <ArrowUpRight size={14} /></a>
        <a href={explorerAccount(record.poolAddress)} target="_blank" rel="noreferrer">Blitz DBC pool <ArrowUpRight size={14} /></a>
        {titanEvidence ? <a href={explorerAccount(record.titanToken!.mint)} target="_blank" rel="noreferrer">Titan token <ArrowUpRight size={14} /></a> : null}
        {titanEvidence ? <a href={explorerAccount(record.titanPoolAddress!)} target="_blank" rel="noreferrer">Titan DBC pool <ArrowUpRight size={14} /></a> : null}
      </div>

      <div className="evidence-transaction-groups">
        <TransactionGroup title="Blitz lifecycle" links={[
          { label: 'Pool configuration', signature: record.transactions.configCreation },
          { label: 'Create pool + first buy', signature: record.transactions.createPoolAndFirstBuy },
          { label: 'Follow-up buy', signature: record.transactions.followUpBuy },
          { label: 'Sell', signature: record.transactions.sell },
          { label: 'Partner fee claim', signature: record.transactions.partnerFeeClaim },
          { label: 'Creator fee claim', signature: record.transactions.creatorFeeClaim },
        ]} />
        {titanEvidence ? (
          <TransactionGroup title="Titan lifecycle" links={[
            { label: 'Pool configuration', signature: record.transactions.titanConfigCreation },
            { label: 'Create pool + first buy', signature: record.transactions.titanCreatePoolAndFirstBuy },
            { label: 'Follow-up buy', signature: record.transactions.titanFollowUpBuy },
            { label: 'Sell', signature: record.transactions.titanSell },
            { label: 'Partner fee claim', signature: record.transactions.titanPartnerFeeClaim },
            { label: 'Creator fee claim', signature: record.transactions.titanCreatorFeeClaim },
          ]} />
        ) : null}
      </div>

      {record.migrationBuilder?.status === 'passed' ? (
        <p className="evidence-disclaimer">
          DAMM v2 migration builder passed for Blitz and Titan using non-empty SDK instruction bundles.
          {record.migrationBuilder.blitz?.instructionCount !== null && record.migrationBuilder.blitz?.instructionCount !== undefined
            ? ' Blitz: ' + record.migrationBuilder.blitz.instructionCount + ' instructions.'
            : ''}
          {record.migrationBuilder.titan?.instructionCount !== null && record.migrationBuilder.titan?.instructionCount !== undefined
            ? ' Titan: ' + record.migrationBuilder.titan.instructionCount + ' instructions.'
            : ''}
          {' '}Neither migration was submitted. No migrated position, escrow or LP lock is claimed. Devnet assets have no Mainnet status or assumed monetary value.
        </p>
      ) : (
        <p className="evidence-disclaimer">Devnet assets have no Mainnet status or assumed monetary value. This certification does not record a DAMM v2 migration submission or migrated LP lock.</p>
      )}
      {record.migrationChecks?.status === 'passed' ? (
        <details className="evidence-transaction-group">
          <summary>
            <span>Live Devnet migration check</span>
            <span>Run #{record.migrationChecks.workflowRunId ?? 'recorded'} <ChevronDown size={15} /></span>
          </summary>
          <div className="evidence-transaction-links">
            {(['blitz', 'titan'] as const).map((tier) => {
              const evidence = record.migrationChecks?.tiers?.[tier];
              if (!evidence) return null;
              return (
                <div key={tier}>
                  <span>{tier.toUpperCase()} · {evidence.status?.replaceAll('_', ' ')}</span>
                  <code>{evidence.quoteReserveSol ?? 'unknown'} / {evidence.migrationThresholdSol ?? 'unknown'} SOL</code>
                  <span>{typeof evidence.progressBps === 'number' ? (evidence.progressBps / 100).toFixed(2) + '% reserve progress' : 'Progress unavailable'}</span>
                  <span>{evidence.migrationInstructionCount ?? 0} SDK instructions ({evidence.dbcMigrationInstructionCount ?? 0} DBC migration)</span>
                  <span>{evidence.signed ? 'signed' : 'not signed'} · {evidence.simulated ? 'simulated' : 'not simulated'} · {evidence.migrationSubmitted ? 'submitted' : 'not submitted'}</span>
                </div>
              );
            })}
          </div>
          <p className="evidence-disclaimer">
            This check reused the existing Blitz and Titan configs and pools. It did not initialize a config, create a pool, buy, sell, claim fees or submit a migration.
          </p>
        </details>
      ) : null}

    </article>
  );
}

function ForcedMigrationCard({ record }: { record: ForcedMigrationTest }) {
  const checkedAt = new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(record.checkedAt));

  return (
    <article className="evidence-certification-card">
      <header className="evidence-card-heading">
        <div>
          <span className="evidence-kicker">DEVNET · FUNDED MIGRATION TEST</span>
          <h2>Blitz graduated to DAMM v2</h2>
          <p>Existing Blitz test pool · Solana Devnet only</p>
        </div>
        <span className="evidence-pass"><ShieldCheck size={14} /> Migration verified</span>
      </header>

      <div className="evidence-certification-meta">
        <div><span>Checked</span><strong>{checkedAt} UTC</strong></div>
        <div><span>Workflow</span><strong>#{record.workflowRunNumber ?? 4}</strong></div>
        <div><span>Curve reserve</span><strong>{record.finalQuoteReserveSol} SOL</strong></div>
        <div><span>Threshold progress</span><strong>{(record.finalProgressBps / 100).toFixed(2)}%</strong></div>
      </div>

      <section className="evidence-address-grid" aria-label="Migrated Devnet accounts">
        <AddressField label="Original Blitz DBC pool" value={record.poolAddress} />
        <AddressField label="DAMM v2 pool" value={record.dammV2.dammPoolAddress} />
        {record.dammV2.positions.map((position, index) => (
          <AddressField key={position.position} label={'DAMM v2 position ' + (index + 1)} value={position.position} />
        ))}
      </section>

      <div className="evidence-explorer-links">
        <a href={explorerTransaction(record.migrationSignature)} target="_blank" rel="noreferrer">View migration transaction <ArrowUpRight size={14} /></a>
        <a href={explorerAccount(record.dammV2.dammPoolAddress)} target="_blank" rel="noreferrer">View DAMM v2 pool <ArrowUpRight size={14} /></a>
        {record.workflowRunUrl ? <a href={record.workflowRunUrl} target="_blank" rel="noreferrer">Open GitHub workflow <ArrowUpRight size={14} /></a> : null}
      </div>

      <div className="evidence-certification-meta">
        <div><span>Permanent lock</span><strong>{record.permanentLockVerified && record.dammV2.permanentLockObserved ? 'Verified on Devnet' : 'Unverified'}</strong></div>
        <div><span>Positions observed</span><strong>{record.dammV2.positionCount}</strong></div>
        <div><span>Unlocked liquidity</span><strong>{record.dammV2.unlockedLiquidity}</strong></div>
        <div><span>Vested liquidity</span><strong>{record.dammV2.vestedLiquidity}</strong></div>
      </div>

      <p className="evidence-disclaimer">
        The pool already held {record.finalQuoteReserveSol} SOL against the {record.migrationThresholdSol} SOL threshold, so this run made no additional buy (actual buy spend: {record.buySpentSol} SOL; maximum cap: {record.maxBuySol} SOL). The migration and two-position permanent-lock fields were verified on Devnet. This certifies the Blitz test pool only—not Titan or any Mainnet pool. Mainnet feature status is separate from this Devnet test: DBC buys and sells are enabled for verified, non-graduated WELP pools; original-creator DBC fee claims are enabled only for eligible verified, non-migrated pools; partner DBC trading-fee claims are limited to the configured WELP fee-claimer across verified, non-migrated pools in the reviewed source branch (the last Production pilot remains until release); DAMM v2 migration and LP-position fee claims remain gated.
      </p>
    </article>
  );
}
export function DevnetEvidencePage() {
  const records = [...archive.certifications].sort((a, b) => Date.parse(b.certifiedAt) - Date.parse(a.certifiedAt));

  return (
    <main className="terminal-page evidence-page">
      <header className="evidence-page-heading">
        <div>
          <div className="evidence-kicker"><ShieldCheck size={14} /> PUBLIC PRE-MAINNET TEST RECORD</div>
          <h1>Devnet evidence</h1>
          <p>Complete launch-lifecycle records, grouped by certification. These prove test-network execution only—not Mainnet launches, liquidity, or monetary value.</p>
        </div>
        <Link href="/system-status" className="evidence-status-link">System status <ArrowUpRight size={14} /></Link>
      </header>

      <div className="evidence-summary-bar">
        <span><i /> {records.length} independently certified {records.length === 1 ? 'record' : 'records'} · {archive.forcedMigrationTests.length} funded migration proof</span>
        <strong>Solana · Devnet only</strong>
      </div>

      {archive.forcedMigrationTests.length ? (
        <section className="evidence-record-list" aria-label="Funded DAMM v2 migration evidence">
          {archive.forcedMigrationTests.map((record) => (
            <ForcedMigrationCard key={record.migrationSignature} record={record as ForcedMigrationTest} />
          ))}
        </section>
      ) : null}

      <section className="evidence-record-list" aria-label="Certified Devnet launch records">
        {records.map((record) => <CertificationCard key={record.transactions.sell} record={record} />)}
      </section>

      <footer className="evidence-page-footnote">
        <span>Evidence is preserved from the public certification archive.</span>
        <Link href="/devnet/coins">Open Devnet coin charts <ArrowUpRight size={14} /></Link>
        <Link href="/coins">Return to Mainnet coin discovery <ArrowUpRight size={14} /></Link>
      </footer>
    </main>
  );
}
