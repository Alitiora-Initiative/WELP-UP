'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Coins,
  FileText,
  LayoutDashboard,
  Menu,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { WalletConnectionControl } from '@/components/WalletConnectionControl';
import { ACTIVE_CLUSTER } from '@/src/config/launchpad';

type NavItem = { label: string; href: string; description: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

const navGroups: NavGroup[] = [
  {
    label: 'WORKSPACE',
    items: [
      { label: 'Launchpad', href: '/', description: 'Discover verified Meteora DBC pools', icon: LayoutDashboard },
      { label: 'All coins', href: '/coins', description: 'Search every discovered WELP DBC pool', icon: Coins },
      { label: 'Create coin', href: '/launch', description: 'Prepare token identity and IPFS metadata', icon: Coins },
      { label: 'Launch rewards', href: '/rewards', description: 'Read accrued creator and partner fees', icon: Wallet },
      { label: 'Portfolio', href: '/portfolio', description: 'View your wallet and DBC holdings', icon: Wallet },
    ],
  },
  {
    label: 'RESOURCES',
    items: [
      { label: 'System status', href: '/system-status', description: 'Launchpad RPC, config and metadata status', icon: Activity },
      { label: 'Documentation', href: '/docs', description: 'Architecture, integration and release gates', icon: BookOpen },
      { label: 'About', href: '/about', description: 'About the Meteora DBC launchpad', icon: BookOpen },
      { label: 'FAQ', href: '/faq', description: 'Wallet, cluster, fees and LP-lock questions', icon: BookOpen },
      { label: 'Whitepaper', href: '/whitepaper', description: 'Stage 1 protocol design and disclosures', icon: FileText },
      { label: 'Safety rules', href: '/safety', description: 'Non-custodial and transaction boundaries', icon: ShieldCheck },
      { label: 'Terms', href: '/terms', description: 'Service terms', icon: FileText },
      { label: 'Privacy', href: '/privacy', description: 'Privacy policy', icon: ShieldCheck },
    ],
  },
];

const mobileNavItems: Array<Pick<NavItem, 'label' | 'href' | 'icon'>> = [
  { label: 'Home', href: '/', icon: LayoutDashboard },
  { label: 'Coins', href: '/coins', icon: Coins },
  { label: 'Launch', href: '/launch', icon: Activity },
  { label: 'Rewards', href: '/rewards', icon: Wallet },
  { label: 'Portfolio', href: '/portfolio', icon: Wallet },
];

function isActivePath(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}

export function TerminalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [groupExpansion, setGroupExpansion] = useState<Record<string, boolean>>({});
  const [solPriceUsd, setSolPriceUsd] = useState<number | null>(null);

  const currentPage = navGroups.flatMap((group) => group.items).find((item) => isActivePath(pathname, item.href));
  const activeGroup = navGroups.find((group) =>
    group.items.some((item) => isActivePath(pathname, item.href)),
  )?.label;
  const pageTitle = currentPage?.label ?? 'WELP UP';

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    let active = true;
    const loadSolPrice = async () => {
      try {
        const response = await fetch('/api/sol-usd', { cache: 'no-store' });
        if (!response.ok) throw new Error('SOL price endpoint unavailable');
        const payload = await response.json() as { priceUsd?: unknown };
        const price = typeof payload.priceUsd === 'number' ? payload.priceUsd : Number(payload.priceUsd);
        if (active) setSolPriceUsd(Number.isFinite(price) && price > 0 ? price : null);
      } catch {
        if (active) setSolPriceUsd(null);
      }
    };
    void loadSolPrice();
    const interval = window.setInterval(() => void loadSolPrice(), 30_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  function toggleSidebar() {
    if (window.matchMedia('(max-width: 900px)').matches) {
      setMobileOpen((value) => !value);
      return;
    }
    setCollapsed((value) => !value);
  }

  function toggleGroup(label: string) {
    setGroupExpansion((current) => ({
      ...current,
      [label]: !(current[label] ?? label === activeGroup),
    }));
  }

  return (
    <div className={'terminal-site command-site' + (collapsed ? ' sidebar-collapsed' : '')}>
      <aside className={'command-sidebar' + (mobileOpen ? ' is-open' : '')} id="welp-app-navigation">
        <div className="command-brand">
          <Link href="/" className="command-brand-link" aria-label="WELP UP overview">
            <Image src="/welp-up-logo.svg" alt="" width={38} height={38} priority />
            <span><strong>WELP UP!</strong><small>SOLANA LAUNCH TERMINAL</small></span>
          </Link>
          <span className="command-network"><i /> {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span>
        </div>

        <nav className="command-nav" aria-label="Application navigation">
          {navGroups.map((group, groupIndex) => {
            const expanded = group.label === 'WORKSPACE' || (groupExpansion[group.label] ?? group.label === activeGroup);
            const groupActive = group.items.some((item) => isActivePath(pathname, item.href));
            return (
              <section className={'command-nav-group' + (groupIndex === 0 ? ' command-nav-primary' : '')} key={group.label}>
                {groupIndex === 0 ? (
                  <p className="command-nav-label">{group.label}</p>
                ) : (
                  <button
                    type="button"
                    className={'command-nav-label command-nav-toggle' + (groupActive ? ' has-active' : '')}
                    onClick={() => toggleGroup(group.label)}
                    aria-expanded={expanded}
                    aria-controls={'welp-nav-' + group.label.toLowerCase()}
                  >
                    <span>{group.label}</span>
                    <ChevronDown size={13} />
                  </button>
                )}
                <div className="command-nav-items" id={'welp-nav-' + group.label.toLowerCase()} hidden={!expanded}>
                    {group.items.map((item) => {
                      const active = isActivePath(pathname, item.href);
                      const Icon = item.icon;
                      return (
                        <Link
                          href={item.href}
                          key={item.href}
                          className={'command-nav-link' + (active ? ' is-active' : '')}
                          onClick={() => setMobileOpen(false)}
                          aria-current={active ? 'page' : undefined}
                          title={collapsed ? item.label : undefined}
                        >
                          <Icon size={17} strokeWidth={1.8} />
                          <span>{item.label}</span>
                          {active ? <i className="command-nav-active-indicator" /> : null}
                        </Link>
                      );
                    })}
                </div>
              </section>
            );
          })}
        </nav>

        <div className="command-sidebar-bottom">
          <div className="command-security-card">
            <span className="command-security-icon"><ShieldCheck size={16} /></span>
            <div><strong>Wallet-controlled</strong><small>Transactions are built and simulated before your connected wallet is asked to sign.</small></div>
          </div>
          <Link href="/system-status" className="command-sidebar-status">
            <span className="command-status-dot" /> Service status <ArrowUpRight size={13} />
          </Link>
        </div>
      </aside>

      {mobileOpen ? (
        <button className="command-scrim" type="button" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
      ) : null}

      <div className="command-content">
        <header className="command-header">
          <div className="command-mobile-header-meta">
            <Link href="/" className="command-mobile-brand" aria-label="WELP UP home">
              <Image src="/welp-up-logo.svg" alt="WELP UP" width={34} height={34} priority />
            </Link>
            <span className="command-mobile-sol-pill" aria-label={solPriceUsd === null ? 'SOL price unavailable' : 'SOL price $' + solPriceUsd.toFixed(2)}>
              <small>SOL</small>
              <strong>{solPriceUsd === null ? '—' : '$' + solPriceUsd.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </span>
          </div>
          <div className="command-header-left">
            <button
              type="button"
              className="command-menu-button"
              onClick={toggleSidebar}
              aria-label="Toggle application navigation"
              aria-expanded={mobileOpen || !collapsed}
              aria-controls="welp-app-navigation"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="command-breadcrumb">
              <span>WELP UP</span><i>/</i><strong>{pageTitle}</strong>
            </div>
          </div>
          <nav className="command-top-nav" aria-label="Primary navigation">
            <Link href="/" className="command-nav-trigger">Discover</Link>
            <Link href="/coins" className="command-nav-trigger">All coins</Link>
            <Link href="/launch" className="command-nav-trigger">Create coin</Link>
            <Link href="/rewards" className="command-nav-trigger">Rewards</Link>
            <Link href="/portfolio" className="command-nav-trigger">Portfolio</Link>
            <Link href="/docs" className="command-nav-trigger">Docs</Link>
          </nav>
          <div className="command-header-actions">
            <span className="command-header-network"><i /> SOLANA {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span>
            <WalletConnectionControl />
          </div>
        </header>

        <div className="site-main">{children}</div>

        <footer className="command-footer">
          <div className="command-footer-brand">
            <Image src="/welp-up-logo.svg" alt="" width={25} height={25} />
            <strong>WELP UP!</strong>
            <span>Meteora DBC launch terminal</span>
          </div>
          <div className="command-footer-links">
            <Link href="/docs">Docs</Link>
            <Link href="/whitepaper">Whitepaper</Link>
            <Link href="/safety">Safety</Link>
            <Link href="/about">About</Link>
            <Link href="/faq">FAQ</Link>
            <a href="https://github.com/Alitiora-Initiative/WELP-UP" target="_blank" rel="noreferrer">Source <ArrowUpRight size={12} /></a>
          </div>
          <small>Solana {ACTIVE_CLUSTER === 'devnet' ? 'Devnet' : 'Mainnet'} · Wallet Standard / Trust Wallet signing · No server-side private keys · Digital assets can lose all value.</small>
        </footer>
      </div>
      <nav className="command-mobile-bottom-nav" aria-label="Primary mobile navigation">
        {mobileNavItems.map((item) => {
          const active = isActivePath(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link href={item.href} key={item.href} className={active ? 'is-active' : ''} aria-current={active ? 'page' : undefined} onClick={() => setMobileOpen(false)}>
              <Icon size={18} strokeWidth={1.9} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
