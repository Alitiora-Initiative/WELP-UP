import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('the homepage renders the Meteora DBC discovery terminal', () => {
  const page = read('app/page.tsx');
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const readme = read('README.md');
  assert.match(page, /LaunchpadDiscoveryTerminal/);
  assert.match(discovery, /Meteora DBC|DBC/);
  assert.match(discovery, /View token details/);
  assert.doesNotMatch(discovery, /QUICK_BUY_PRESETS|wl-quickbuy|buySize|MarketAnalyst|AutonomousPage|Webacy/);
  assert.match(readme, /Solana Meteora DBC Launchpad/);
  assert.doesNotMatch(readme, /Jupiter Swap API|AI analyst|market screener|vault custody/i);
});

test('the homepage no longer imports the previous market dashboard', () => {
  assert.doesNotMatch(read('app/page.tsx'), /TerminalHome|Dashboard|MarketBoard|SignalsBoard/);
});


test('Devnet certification receipts live on their own page, separate from token discovery', () => {
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const evidence = read('components/LaunchpadDevnetEvidence.tsx');
  const route = read('app/devnet-evidence/page.tsx');
  const archive = read('public/launchpad/devnet-certifications.json');
  assert.doesNotMatch(discovery, /devnet-certifications|Verified Devnet launch tests/);
  assert.match(evidence, /devnet-certifications.json/);
  assert.match(evidence, /Stage 1 lifecycle evidence/);
  assert.match(evidence, /DAMM v2 migration was build-checked but was not submitted/i);
  assert.match(route, /LaunchpadDevnetEvidence/);
  assert.ok(archive.includes('WELP Blitz Devnet Stage 1'));
  assert.ok(archive.includes('WELP Titan Devnet Stage 1'));
});

test('mobile wallet handoff offers multiple official wallet deep links and in-app auto-connect', () => {
  const wallet = read('components/WalletConnectionControl.tsx');
  assert.match(wallet, /openInMobileWallet/);
  assert.match(wallet, /link\.trustwallet\.com\/open_url/);
  assert.match(wallet, /coin_id', '501'/);
  assert.match(wallet, /phantom\.app\/ul\/browse/);
  assert.match(wallet, /solflare\.com\/ul\/v1\/browse/);
  assert.match(wallet, /link\.metamask\.io\/dapp/);
  assert.match(wallet, /backpack\.app\/ul\/v1\/browse/);
  assert.match(wallet, /encodeURIComponent\(appUrl\)/);
  assert.match(wallet, /encodeURIComponent\(window\.location\.origin\)/);
  assert.match(wallet, /welp_wallet_connect/);
  assert.match(wallet, /connectionIntentAttempted/);
  assert.match(wallet, /Trust Wallet/);
  assert.match(wallet, /Phantom/);
  assert.match(wallet, /Solflare/);
  assert.match(wallet, /MetaMask/);
  assert.match(wallet, /Backpack/);
  const shellStyles = read('app/terminal.css');
  assert.match(shellStyles, /wallet-mobile-links/);
  assert.match(shellStyles, /min-height:44px/);
});
