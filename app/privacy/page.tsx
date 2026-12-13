import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { AppSidebar } from '@/components/AppSidebar';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';
import './legal.css';

export const metadata = {
  title: 'Privacy Policy',
  description: 'Privacy information about public Solana data, connected-wallet interactions and WELP UP metadata uploads.',
};

export default async function PrivacyPage() {
  let policy = '';
  try {
    policy = await readFile(path.join(process.cwd(), 'PRIVACY.md'), 'utf8');
  } catch {
    policy = '# Privacy Policy\n\nThe current privacy document is unavailable.';
  }

  return (
    <main className="legacy-app-page">
      <AppSidebar active="privacy" status="No server-side wallet keys" />
      <section className="legacy-page-content legal-page">
        <header className="legal-page-header">
          <div><span className="eyebrow">WELP UP / PRIVACY</span><h1>Privacy policy</h1><p>Public blockchain data, wallet provider access and metadata uploads.</p></div>
          <span className="status-pill neutral">SOLANA {ACTIVE_CLUSTER.toUpperCase()}</span>
        </header>
        <div className="legal-highlight"><strong>Wallet keys stay with your wallet provider</strong><p>WELP does not request or store seed phrases, recovery phrases or private keys. Public wallet addresses and Solana transactions are visible on-chain independently of WELP.</p></div>
        <article className="legal-document"><div className="markdown-document">{policy}</div></article>
      </section>
    </main>
  );
}