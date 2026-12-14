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


test('certified Devnet test tokens are visible on the homepage as well as the all-coins directory', () => {
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const archive = read('public/launchpad/devnet-certifications.json');
  assert.ok(discovery.includes('devnet-certifications.json'));
  assert.ok(discovery.includes('devnetCertifications.length'));
  assert.ok(!discovery.includes('directory && devnetCertifications.length'));
  assert.ok(discovery.includes('Verified Devnet launch tests'));
  assert.ok(archive.includes('WELP Blitz Devnet Stage 1'));
  assert.ok(archive.includes('WELP Titan Devnet Stage 1'));
});

test('mobile wallet handoff supports Trust Wallet, Phantom and Solflare deep links', () => {
  const wallet = read('components/WalletConnectionControl.tsx');
  assert.match(wallet, /openInMobileWallet/);
  assert.match(wallet, /link\.trustwallet\.com\/open_url/);
  assert.match(wallet, /coin_id', '501'/);
  assert.match(wallet, /phantom\.com\/ul\/browse/);
  assert.match(wallet, /solflare\.com\/ul\/v1\/browse/);
  assert.match(wallet, /encodeURIComponent\(currentUrl\)/);
  assert.match(wallet, /encodeURIComponent\(appOrigin\)/);
  assert.match(wallet, /Trust Wallet/);
  assert.match(wallet, /Phantom/);
  assert.match(wallet, /Solflare/);
  const shellStyles = read('app/terminal.css');
  assert.match(shellStyles, /wallet-mobile-links/);
  assert.match(shellStyles, /min-height:44px/);
});
