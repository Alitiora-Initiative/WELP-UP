import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Trade navigation describes the enabled verified-pool Mainnet execution scope', () => {
  const shell = read('components/TerminalShell.tsx');
  assert.match(shell, /description: 'Buy and sell verified, non-graduated WELP DBC pools with live quotes and wallet approval'/);
  assert.doesNotMatch(shell, /Mainnet order execution is still gated/);
  assert.match(shell, /description: 'View finalized receipts and live verification for the WELP Mainnet Blitz and Titan PoolConfigs'/);
  assert.doesNotMatch(shell, /Initialize and verify WELP Mainnet PoolConfigs/);
});

test('sidebar hover highlights only the navigation label, not the icon tile', () => {
  const css = read('app/terminal.css');
  const finalOverrides = css.slice(css.lastIndexOf('/* Unified WELP orange brand accent'));
  const hover = finalOverrides.match(/\.command-site \.command-nav-link:hover\s*\{([^}]*)\}/);
  const icon = finalOverrides.match(/\.command-site \.command-nav-link:hover svg\s*\{([^}]*)\}/);
  const label = finalOverrides.match(/\.command-site \.command-nav-link:hover span\s*\{([^}]*)\}/);
  const activeIcon = finalOverrides.match(/\.command-site \.command-nav-link\.is-active svg\s*\{([^}]*)\}/);

  assert.ok(hover, 'navigation hover rule exists');
  assert.ok(icon, 'navigation icon hover rule exists');
  assert.ok(label, 'navigation label hover rule exists');
  assert.ok(activeIcon, 'active navigation icon rule exists');
  assert.match(hover[1], /background:\s*transparent\s*!important/);
  assert.match(hover[1], /border-color:\s*transparent\s*!important/);
  assert.match(icon[1], /color:\s*#87927f\s*!important/i);
  assert.match(icon[1], /background:\s*transparent\s*!important/);
  assert.match(label[1], /color:\s*#ff8a3d\s*!important/i);
  assert.match(label[1], /text-shadow:.*!important/);
  assert.match(activeIcon[1], /background:\s*transparent\s*!important/);
  assert.match(activeIcon[1], /box-shadow:\s*none\s*!important/);
  assert.match(finalOverrides, /\.command-site \.command-nav-link\.is-active span\s*\{[^}]*color:\s*#ff8a3d\s*!important/i);
  assert.match(finalOverrides, /\.command-site \.command-nav-active-indicator\s*\{[^}]*background:\s*#ff8a3d\s*!important/i);
});

test('shared brand accents are orange while semantic status colors remain distinct', () => {
  const css = read('app/terminal.css');
  const brand = css.slice(css.lastIndexOf('/* Unified WELP orange brand accent'));
  const trade = read('components/launchpad-trade.css');

  assert.match(brand, /color-scheme:\s*dark/);
  assert.match(brand, /--terminal-accent:\s*#ff8a3d/);
  assert.match(brand, /--terminal-green:\s*#60c995/);
  assert.match(brand, /--terminal-red:\s*#f07a72/);
  assert.match(brand, /\.wl-trade-eyebrow[\s\S]*?color:\s*#ff8a3d/);
  assert.match(brand, /\.wl-devnet-kicker[\s\S]*?color:\s*#ff8a3d/);
  assert.match(brand, /\.wl-devnet-chart-panel-head span:first-child[\s\S]*?color:\s*#ff8a3d/);
  assert.match(brand, /\.wl-evidence-explorer-links a/);
  assert.match(brand, /\.wl-evidence-kicker[\s\S]*?color:\s*#ff8a3d/);
  assert.match(brand, /\.wl-status-proof-link[\s\S]*?color:\s*#ff8a3d/);
  assert.match(trade, /\.wl-trade-tabs button\.is-active\.is-buy\{border-color:#8cc54e/);
  assert.match(trade, /\.wl-trade-tabs button\.is-active\.is-sell\{border-color:#cb8176/);
});

test('active application pages share consistent content gutters and heading rhythm', () => {
  const css = read('app/terminal.css');
  const layout = css.slice(css.lastIndexOf('/* Unified page geometry:'));

  assert.match(layout, /\.wl-launchpad,[\s\S]*?\.wl-studio-page\s*\)\s*\{[\s\S]*?width:\s*min\(calc\(100% - 48px\), 1380px\)/);
  assert.match(layout, /\.wl-docs-page\s*\{[\s\S]*?width:\s*min\(calc\(100% - 48px\), 1180px\)/);
  assert.match(layout, /padding-top:\s*36px\s*!important/);
  assert.match(layout, /padding-bottom:\s*60px\s*!important/);
  assert.match(layout, /\.wl-studio-head h1[\s\S]*?font-size:\s*clamp\(32px, 4\.2vw, 54px\)\s*!important/);
  assert.match(layout, /@media \(max-width: 760px\)[\s\S]*?width:\s*calc\(100% - 28px\)\s*!important/);
  assert.match(layout, /@media \(max-width: 760px\)[\s\S]*?padding-top:\s*24px\s*!important/);
});

test('Trade and Devnet use unified dark surfaces with distinct semantic states', () => {
  const css = read('app/terminal.css');
  const theme = css.slice(css.lastIndexOf('/* Unified Trade and Devnet workspace surfaces:'));

  assert.match(theme, /\.wl-trade-market, \.wl-trade-order[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-trade-submit\.is-buy[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-trade-submit\.is-sell[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-trade-buy-receipt[\s\S]*?rgb\(96 201 149 \/ 42%\)/);
  assert.match(theme, /\.wl-trade-error[\s\S]*?rgb\(240 122 114 \/ 38%\)/);
  assert.match(theme, /\.wl-devnet-coin-card,[\s\S]*?\.wl-devnet-info-panel[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-devnet-warning[\s\S]*?rgb\(230 189 105 \/ 9%\)/);
  assert.match(theme, /\.wl-devnet-coin-state \.is-curve[\s\S]*?color: #80d7aa/);
  assert.match(theme, /\.wl-devnet-coin-state \.is-graduated[\s\S]*?color: #e6bd69/);
  assert.match(theme, /\.wl-devnet-trade-row \.is-buy[\s\S]*?color: #80d7aa/);
  assert.match(theme, /\.wl-devnet-trade-row \.is-sell[\s\S]*?color: #f08a82/);
});

test('Creator Fees and Portfolio share the dark mineral surface system', () => {
  const css = read('app/terminal.css');
  const theme = css.slice(css.lastIndexOf('/* Unified Creator Fees and Portfolio presentation:'));

  assert.match(theme, /\.wl-rewards-summary > div,[\s\S]*?\.wl-portfolio-connect[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-reward-pool-controls button[\s\S]*?min-height: 36px/);
  assert.match(theme, /\.wl-claim-status\[aria-label="Review Mainnet fee claim"\][\s\S]*?rgb\(255 138 61 \/ 9%\)/);
  assert.match(theme, /div\.wl-claim-status[\s\S]*?rgb\(96 201 149 \/ 10%\)/);
  assert.match(theme, /\.wl-rewards-error\[role="alert"\][\s\S]*?rgb\(240 122 114 \/ 10%\)/);
  assert.match(theme, /\.wl-portfolio-error[\s\S]*?rgb\(240 122 114 \/ 10%\)/);
});

test('Token Details follows the shared orange/charcoal system and preserves semantic states', () => {
  const css = read('app/terminal.css');
  const theme = css.slice(css.lastIndexOf('/* Unified Token Details surface and status system.'));
  const detail = read('components/LaunchpadTokenWarRoom.tsx');

  assert.match(theme, /\.wl-war-hero,[\s\S]*?\.wl-market-panel[\s\S]*?background:[\s\S]*?linear-gradient/);
  assert.match(theme, /\.wl-trading-cta[\s\S]*?background: linear-gradient\(180deg, #ff9b5b, #ff7b2f\)/);
  assert.match(theme, /\.wl-war-progress-track span[\s\S]*?linear-gradient\(90deg, #e97835, #ffad78\)/);
  assert.match(theme, /\.wl-claim-controls button[\s\S]*?border: 1px solid rgb\(255 138 61 \/ 40%\)/);
  assert.match(theme, /\.wl-claim-controls button:disabled[\s\S]*?cursor: not-allowed/);
  assert.match(theme, /\.wl-market-provider-grid article[\s\S]*?background:[\s\S]*?linear-gradient/);
  assert.match(theme, /\.wl-anti-sniper-banner[\s\S]*?rgb\(230 189 105 \/ 8%\)/);
  assert.match(theme, /\.wl-war-error,[\s\S]*?\.wl-market-provider-error[\s\S]*?rgb\(240 122 114 \/ 9%\)/);
  assert.match(theme, /\.wl-transaction-receipt[\s\S]*?rgb\(96 201 149 \/ 11%\)/);
  assert.match(theme, /section\.wl-transaction-receipt\[aria-label="Review Mainnet fee claim"\][\s\S]*?rgb\(255 138 61 \/ 9%\)/);
  assert.match(theme, /\.wl-trade-row > b\.is-buy[\s\S]*?color: #80d7aa/);
  assert.match(theme, /\.wl-trade-row > b\.is-sell[\s\S]*?color: #f08a82/);
  assert.match(detail, /row\.close >= row\.open/);
  assert.match(detail, /rising \? '#a8d75b' : '#e7857b'/);
});

test('Safety and System Status share dark-orange surfaces and semantic states', () => {
  const css = read('app/terminal.css');
  const theme = css.slice(css.lastIndexOf('/* Safety and System Status: clear scope, dark surfaces and semantic states. */'));

  assert.match(theme, /\.wl-status-card[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-status-pill\.is-good[\s\S]*?rgb\(96 201 149 \/ 11%\)/);
  assert.match(theme, /\.wl-status-pill\.is-warning[\s\S]*?rgb\(230 189 105 \/ 9%\)/);
  assert.match(theme, /\.wl-status-error[\s\S]*?rgb\(240 122 114 \/ 10%\)/);
  assert.match(theme, /\.wl-status-boundary-copy[\s\S]*?display: grid/);
  assert.match(theme, /\.wl-safety-card[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-safety-alert[\s\S]*?rgb\(230 189 105 \/ 9%\)/);
  assert.match(theme, /\.wl-safety-release[\s\S]*?background: linear-gradient/);
  assert.match(theme, /\.wl-status-page, \.wl-safety-page[\s\S]*?outline: 2px solid #ff8a3d/);
});

test('wallet transaction confirmations and claim review are announced accessibly', () => {
  const launch = read('components/LaunchpadCreateCoin.tsx');
  const rewards = read('components/LaunchpadRewards.tsx');
  const tokenDetails = read('components/LaunchpadTokenWarRoom.tsx');
  const styles = read('app/terminal.css');

  const launchReceipts = launch.match(/<div className="wl-pinned-result" role="status" aria-live="polite">/g) ?? [];
  assert.equal(launchReceipts.length, 2, 'PoolConfig and token-pool confirmations must be live status messages');
  assert.match(rewards, /\{claimReceipt \? <div className="wl-claim-status" role="status" aria-live="polite">/);
  assert.match(tokenDetails, /<section className="wl-transaction-receipt" aria-label="Review Mainnet fee claim" aria-live="polite">/);
  assert.match(tokenDetails, /\{claimReceipt \? <div className="wl-transaction-receipt" role="status" aria-live="polite">/);
  assert.match(styles, /section\.wl-transaction-receipt\[aria-label="Review Mainnet fee claim"\]/);
});

test('responsive navigation uses the same breakpoint in CSS and interaction logic', () => {
  const shell = read('components/TerminalShell.tsx');
  const styles = read('app/terminal.css');

  assert.match(shell, /matchMedia\('\(max-width: 980px\)'\)/);
  assert.match(styles, /@media \(max-width: 980px\)/);
  assert.doesNotMatch(shell, /max-width: 900px/);
  assert.match(shell, /inert=\{isMobile && !mobileOpen\}/);
  assert.match(shell, /aria-hidden=\{isMobile && !mobileOpen\}/);
});

test('mobile navigation locks background scroll and keeps keyboard focus in the drawer', () => {
  const shell = read('components/TerminalShell.tsx');

  assert.match(shell, /document\.body\.style\.overflow = 'hidden'/);
  assert.match(shell, /event\.key !== 'Tab'/);
  assert.match(shell, /last\.focus\(\)/);
  assert.match(shell, /first\.focus\(\)/);
  assert.match(shell, /previousFocus\.focus\(\)/);
  assert.match(shell, /event\.key === 'Escape'/);
});


test('Creator Studio logo picker uses native button keyboard behavior', () => {
  const launch = read('components/LaunchpadCreateCoin.tsx');
  const styles = read('components/launchpad-studio.css');
  const uploadClassIndex = launch.indexOf("className={'wl-upload-zone'");
  assert.notEqual(uploadClassIndex, -1, 'logo picker must remain present');
  const buttonStart = launch.lastIndexOf('<button', uploadClassIndex);
  const buttonEnd = launch.indexOf('</button>', uploadClassIndex);
  assert.ok(buttonStart >= 0 && buttonEnd > buttonStart, 'logo picker must be a button element');
  const uploadButton = launch.slice(buttonStart, buttonEnd);
  assert.match(uploadButton, /type="button"/);
  assert.match(uploadButton, /aria-label="Choose a token logo"/);
  assert.match(uploadButton, /aria-describedby="wl-logo-help"/);
  assert.doesNotMatch(uploadButton, /role="button"|tabIndex=|onKeyDown=/);
  assert.match(launch.slice(buttonEnd, launch.indexOf('</section>', buttonEnd)), /<input ref={fileInput} type="file"[^>]*hidden/);
  assert.match(launch, /function handleDrop\(event: DragEvent<HTMLButtonElement>\)/);
  assert.match(styles, /\.wl-studio-page button\.wl-upload-zone\s*\{[\s\S]*?width:\s*100%[\s\S]*?appearance:\s*none/);
  assert.match(styles, /\.wl-studio-page button\.wl-upload-zone:focus-visible\s*\{[\s\S]*?outline:\s*2px solid var\(--wl-launch-accent\)/);
});
