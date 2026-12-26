import type { Metadata } from 'next';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Link from 'next/link';
import { createWelpSocialMetadata } from '@/lib/site-metadata';

export const metadata: Metadata = {
  title: 'Privacy policy',
  description: 'Read how WELP UP handles public wallet addresses, creator metadata, IPFS uploads, service logs and privacy requests.',
  alternates: { canonical: '/privacy' },
  ...createWelpSocialMetadata({
    title: "Privacy policy",
    description: "Read how WELP UP handles public wallet addresses, creator metadata, IPFS uploads, service logs and privacy requests.",
    path: '/privacy',
  }),
};

type Block =
  | { kind: 'heading'; text: string; level: number }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; items: string[] };

function parseDocument(markdown: string): Block[] {
  const blocks: Block[] = [];
  const lines = markdown.split(/\r?\n/);
  let paragraph: string[] = [];
  let list: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
    paragraph = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ kind: 'list', items: list });
    list = [];
  };
  for (const line of lines) {
    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      blocks.push({ kind: 'heading', text: heading[2], level: heading[1].length });
    } else if (/^\s*[-*]\s+/.test(line)) {
      flushParagraph();
      list.push(line.replace(/^\s*[-*]\s+/, ''));
    } else if (!line.trim() || /^---+$/.test(line.trim())) {
      flushParagraph();
      flushList();
    } else {
      flushList();
      paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return blocks;
}

function inline(value: string) {
  return value.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part);
    if (!link) return part;
    const [, label, href] = link;
    if (href.startsWith('http') || href.startsWith('mailto:')) {
      return <a key={index} href={href} target="_blank" rel="noopener noreferrer">{label}</a>;
    }
    const route = href === 'PRIVACY.md' ? '/privacy'
      : href === 'TERMS.md' ? '/terms'
      : href === 'LIMITS.md' ? '/safety'
      : href === 'ROADMAP.md' ? '/docs'
      : href === 'README.md' ? '/'
      : href.startsWith('/') ? href : '/docs';
    return <Link key={index} href={route}>{label}</Link>;
  });
}

const document = readFileSync(join(process.cwd(), 'PRIVACY.md'), 'utf8');
const blocks = parseDocument(document);

export default function PrivacyPage() {
  return (
    <main className="terminal-page feature-page">
      <header className="page-heading">
        <div>
          <div className="eyebrow"><i className="eyebrow-dot" /> WELP UP · PRIVACY NOTICE</div>
          <h1>Privacy <span>policy.</span></h1>
          <p>How the launchpad handles wallet addresses, public on-chain information, creator metadata and service requests.</p>
        </div>
      </header>
      <article className="terminal-panel terms-document">
        {blocks.map((block, index) => {
          if (block.kind === 'heading') {
            const Heading = block.level === 1 || block.level === 2 ? 'h2' : 'h3';
            return <Heading className={block.level === 1 ? 'terms-title' : 'terms-heading'} key={index}>{block.text}</Heading>;
          }
          if (block.kind === 'list') {
            return <ul key={index}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{inline(item)}</li>)}</ul>;
          }
          return <p key={index}>{inline(block.text)}</p>;
        })}
      </article>
      <footer className="footer">
        <span>WELP UP · Privacy policy</span>
        <Link href="/">Back to launchpad</Link>
      </footer>
    </main>
  );
}
