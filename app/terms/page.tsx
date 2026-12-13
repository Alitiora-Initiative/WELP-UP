import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { AppSidebar } from '@/components/AppSidebar';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';
import './legal.css';

export const metadata = {
  title: 'Terms & Conditions',
  description: 'Terms and risk disclosures for WELP UP, the non-custodial Meteora DBC and DAMM v2 launchpad.',
};

export default async function TermsPage() {
  let terms = '';
  try {
    terms = await readFile(path.join(process.cwd(), 'TERMS.md'), 'utf8');
  } catch {
    terms = '# Terms & Conditions\n\nThe current Terms document is unavailable. Do not infer legal terms from application behaviour.';
  }

  return (
    <main className="legacy-app-page">
      <AppSidebar active="terms" status="Meteora DBC · Wallet controlled" />
      <section className="legacy-page-content legal-page">
        <header className="legal-page-header">
          <div><span className="eyebrow">WELP UP / LEGAL</span><h1>Terms &amp; Conditions</h1><p>Product scope, wallet authority and digital-asset risk disclosures.</p></div>
          <span className="status-pill warning">SOLANA {ACTIVE_CLUSTER.toUpperCase()}</span>
        </header>
        <div className="legal-highlight"><strong>Non-custodial wallet signing</strong><p>WELP does not hold your wallet private key. Verify the cluster, transaction details and recipient in your wallet before signing. On-chain confirmation—not a UI message—determines whether a transaction succeeded.</p></div>
        <article className="legal-document"><div className="markdown-document">{terms}</div></article>
      </section>
    </main>
  );
}