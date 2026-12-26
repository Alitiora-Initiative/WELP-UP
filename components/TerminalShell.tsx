'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useConnectedWallet } from '@solana/kit-plugin-wallet/react';
import type { ReactNode } from 'react';
import {
  Activity,
  ArrowLeftRight,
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
import { mainnetClient } from '@/components/Providers';
import { ACTIVE_CLUSTER, PARTNER_FEE_CLAIMER } from '@/src/config/launchpad';

type NavItem = { label: string; href: string; description: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };

const navGroups: NavGroup[] = [
  {
    label: 'WORKSPACE',
    items: [
      { label: 'Launchpad', href: '/', description: 'Discover verified Meteora DBC pools', icon: LayoutDashboard },
      { label: 'All coins', href: '/coins', description: 'Search every discovered WELP DBC pool', icon: Coins },
      { label: 'Devnet charts', href: '/devnet/coins', description: 'View certified Solana Devnet test coins and on-chain charts', icon: Activity },
      { label: 'Trade', href: '/trade', description: 'Buy and sell verified, non-graduated WELP DBC pools with live quotes and wallet approval', icon: ArrowLeftRight },
      { label: 'Pool stages', href: '/pool-stages', description: 'Explore new, graduating and migrated pools', icon: Activity },
      { label: 'Launch a token', href: '/launch', description: 'Configure Blitz or Titan, publish metadata and launch a Meteora DBC coin', icon: Coins },
      { label: 'Creator fees', href: '/rewards', description: 'Read accrued creator and partner fees', icon: Wallet },
      { label: 'Portfolio', href: '/portfolio', description: 'View your wallet and DBC holdings', icon: Wallet },
    ],
  },
  {
    label: 'RESOURCES',
    items: [
      { label: 'System status', href: '/system-status', description: 'Launchpad RPC, config and metadata status', icon: Activity },
      { label: 'Documentation', href: '/docs', description: 'Architecture, integration and release gates', icon: BookOpen },
      { label: 'Whitepaper', href: '/whitepaper', description: 'Protocol design and launch disclosures', icon: FileText },
      { label: 'Safety rules', href: '/safety', description: 'Non-custodial and transaction boundaries', icon: ShieldCheck },
      { label: 'Terms', href: '/terms', description: 'Service terms', icon: FileText },
      { label: 'Privacy', href: '/privacy', description: 'Privacy policy', icon: ShieldCheck },
    ],
  },
];

function isActivePath(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}

export function TerminalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const connected = useConnectedWallet(mainnetClient);
  const isPartnerAdmin = connected?.account.address === PARTNER_FEE_CLAIMER;
  const visibleNavGroups: NavGroup[] = isPartnerAdmin
    ? [
        ...navGroups,
        {
          label: 'OPERATOR',
          items: [
            {
              label: 'Partner administration',
              href: '/admin',
              description: 'View finalized receipts and live verification for the WELP Mainnet Blitz and Titan PoolConfigs',
              icon: ShieldCheck,
            },
          ],
        },
      ]
    : navGroups;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [groupExpansion, setGroupExpansion] = useState<Record<string, boolean>>({});
  const activeGroup = visibleNavGroups.find((group) =>
    group.items.some((item) => isActivePath(pathname, item.href)),
  )?.label;
  const isDevnetMarketPage = pathname === '/devnet/coins' || pathname.startsWith('/devnet/token/');
  const pageTitle =
    visibleNavGroups.flatMap((group) => group.items).find((item) => isActivePath(pathname, item.href))?.label ??
    (pathname === '/liquidity'
      ? 'Liquidity and locks'
      : pathname === '/devnet-evidence'
        ? 'Devnet evidence'
        : pathname === '/admin'
          ? 'Partner administration'
          : pathname.startsWith('/token/')
            ? 'Token details'
            : 'WELP UP');

  useEffect(() => {
    const media = window.matchMedia('(max-width: 980px)');
    const updateMobileLayout = () => {
      setIsMobile(media.matches);
      if (!media.matches) setMobileOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    updateMobileLayout();
    media.addEventListener('change', updateMobileLayout);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      media.removeEventListener('change', updateMobileLayout);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen || !isMobile) return;

    const sidebar = document.getElementById('welp-app-navigation');
    if (!sidebar) return;

    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const getFocusable = () =>
      Array.from(sidebar.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'))
        .filter((element) => !element.hasAttribute('hidden') && element.getClientRects().length > 0);

    document.body.style.overflow = 'hidden';
    getFocusable()[0]?.focus();

    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', trapFocus);
    return () => {
      window.removeEventListener('keydown', trapFocus);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [mobileOpen, isMobile]);

  function toggleSidebar() {
    if (window.matchMedia('(max-width: 980px)').matches) {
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
      <aside
        className={'command-sidebar' + (mobileOpen ? ' is-open' : '')}
        id="welp-app-navigation"
        aria-label="Main application navigation"
        aria-hidden={isMobile && !mobileOpen}
        inert={isMobile && !mobileOpen}
      >
        <div className="command-brand">
          <Link href="/" className="command-brand-link" aria-label="WELP UP overview">
            <Image src="/welp-up-logo.svg" alt="" width={38} height={38} priority />
            <span><strong>WELP UP!</strong><small>SOLANA DBC LAUNCHPAD</small></span>
          </Link>
          <span className="command-network"><i /> {isDevnetMarketPage ? 'DEVNET · READ ONLY' : ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span>
        </div>

        <nav className="command-nav" aria-label="Application navigation">
          {visibleNavGroups.map((group, groupIndex) => {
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
            <div><strong>Wallet-controlled</strong><small>Creator-owned launches and verified-pool DBC buys/sells use live quotes and wallet approval. Original creators can claim eligible DBC fees on verified non-graduated pools; WELP partner claims remain limited to the approved pilot. Mainnet DAMM v2 migration and LP claims remain gated.</small></div>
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
          <div className="command-header-left">
            <button
              type="button"
              className="command-menu-button"
              onClick={toggleSidebar}
              aria-label="Toggle application navigation"
              aria-expanded={isMobile ? mobileOpen : !collapsed}
              aria-controls="welp-app-navigation"
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <div className="command-breadcrumb">
              <span>WELP UP</span><i>/</i><strong>{pageTitle}</strong>
            </div>
          </div>
          <div className="command-header-actions">
            {isDevnetMarketPage ? (
              <span className="command-header-network"><i /> SOLANA DEVNET · READ ONLY</span>
            ) : (
              <>
                <span className="command-header-network"><i /> SOLANA {ACTIVE_CLUSTER === 'devnet' ? 'DEVNET' : 'MAINNET'}</span>
                <WalletConnectionControl />
              </>
            )}
          </div>
        </header>

        <div className="site-main">{children}</div>

        <footer className="command-footer">
          <div className="command-footer-brand">
            <Image src="/welp-up-logo.svg" alt="" width={25} height={25} />
            <strong>WELP UP!</strong>
            <span>Meteora DBC launchpad</span>
          </div>
          <div className="command-footer-links">
            <Link href="/docs">Docs</Link>
            <Link href="/whitepaper">Whitepaper</Link>
            <Link href="/safety">Safety</Link>
            <Link href="/liquidity">Liquidity</Link>
            <Link href="/devnet-evidence">Devnet records</Link>
            <a href="https://github.com/Alitiora-Initiative/WELP-UP" target="_blank" rel="noreferrer">Source <ArrowUpRight size={12} /></a>
          </div>
          <small>Digital assets can lose all value. Review every wallet transaction.</small>
        </footer>
      </div>
    </div>
  );
}
