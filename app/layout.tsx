import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/Providers';
import { TerminalShell } from '@/components/TerminalShell';
import './globals.css';
import './terminal.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' });
const geistMono = Geist_Mono({ subsets: ['latin'], variable: '--font-geist-mono' });

export const metadata: Metadata = {
  metadataBase: new URL('https://welpup.fun'),
  title: { default: 'WELP UP! — Solana DBC Launchpad', template: '%s · WELP UP!' },
  description: 'Discover verified Meteora DBC pools, launch creator-owned tokens, trade eligible non-graduated WELP pools with wallet approval, and inspect live Solana on-chain data.',
  applicationName: 'WELP UP!',
  keywords: ['Solana', 'Meteora', 'Dynamic Bonding Curve', 'token launchpad', 'on-chain token discovery'],
  alternates: { canonical: 'https://welpup.fun' },
  openGraph: {
    type: 'website',
    url: 'https://welpup.fun',
    siteName: 'WELP UP!',
    title: 'WELP UP! — Solana DBC Launchpad',
    description: 'Discover verified Meteora DBC pools, launch creator-owned tokens and trade eligible non-graduated WELP pools with wallet approval.',
    images: [{ url: '/welp-up-logo.svg', width: 512, height: 512, alt: 'WELP UP! logo' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'WELP UP! — Solana DBC Launchpad',
    description: 'Discover verified Meteora DBC pools, launch creator-owned tokens and trade eligible non-graduated WELP pools with wallet approval.',
  },
  robots: { index: true, follow: true },
  icons: { icon: [{ url: '/favicon.svg', type: 'image/svg+xml' }, { url: '/icon.svg', type: 'image/svg+xml' }], apple: [{ url: '/icon.svg', type: 'image/svg+xml' }] },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} bg-background`}>
      <body className="font-sans">
        <Providers><TerminalShell>{children}</TerminalShell></Providers>
      </body>
    </html>
  );
}
