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
  assert.match(discovery, /SHARED PARTNER CONFIG STATUS/);
  assert.match(discovery, /Blitz and Titan partner configs verified/);
  assert.match(discovery, /Verifying shared partner PoolConfigs/);
  assert.doesNotMatch(discovery, /Partner PoolConfig not initialized/);
  assert.match(discovery, /isPartnerOwned === true/);
  assert.match(discovery, /Both shared Mainnet PoolConfigs are live-verified/);
  assert.doesNotMatch(discovery, /QUICK_BUY_PRESETS|wl-quickbuy|buySize|MarketAnalyst|AutonomousPage|Webacy/);
  assert.match(readme, /Solana Meteora DBC Launchpad/);
  assert.doesNotMatch(readme, /Jupiter Swap API|AI analyst|market screener|vault custody/i);
});

test('the homepage no longer imports the previous market dashboard', () => {
  assert.doesNotMatch(read('app/page.tsx'), /TerminalHome|Dashboard|MarketBoard|SignalsBoard/);
});


test('Devnet certification receipts live on their own evidence page, not in coin discovery', () => {
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const evidenceRoute = read('app/devnet-evidence/page.tsx');
  const evidencePage = read('components/DevnetEvidencePage.tsx');
  const archive = read('public/launchpad/devnet-certifications.json');
  assert.match(discovery, /href="\/devnet-evidence"/);
  assert.doesNotMatch(discovery, /devnet-certifications\.json|Verified Devnet launch tests/);
  assert.match(evidenceRoute, /DevnetEvidencePage/);
  assert.match(evidencePage, /devnet-certifications\.json/);
  assert.match(evidencePage, /Blitz lifecycle/);
  assert.match(evidencePage, /Titan lifecycle/);
  assert.match(evidencePage, /DAMM v2 migration builder passed for Blitz and Titan/);
  assert.match(evidencePage, /Neither migration was submitted/);
  assert.match(evidencePage, /Live Devnet migration check/);
  assert.match(evidencePage, /not simulated/);
  assert.match(archive, /"migrationBuilder"/);
  assert.match(archive, /"migrationChecks"/);
  assert.match(read('scripts/devnet-migration-check.ts'), /DEVNET_TEST_KEYPAIR/);
  assert.ok(archive.includes('WELP Blitz Devnet Stage 1'));
  assert.ok(archive.includes('WELP Titan Devnet Stage 1'));
});

test('liquidity page separates live migration data from unverified LP locks', () => {
  const route = read('app/liquidity/page.tsx');
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  assert.match(route, /LaunchpadDiscoveryTerminal liquidity/);
  assert.match(discovery, /LP lock records/);
  assert.match(discovery, /Position and escrow data not verified/);
  assert.match(discovery, /Lock data not checked/);
  assert.match(discovery, /Pool state is unavailable, so migration and lock details cannot be checked right now/);
  assert.match(discovery, /No lock percentage, unlock date, or permanent-lock claim is inferred/);
});

test('mobile wallet handoff supports Trust Wallet, Phantom and Solflare deep links', () => {
  const wallet = read('components/WalletConnectionControl.tsx');
  assert.match(wallet, /openInMobileWallet/);
  assert.match(wallet, /link\.trustwallet\.com\/open_url/);
  assert.match(wallet, /coin_id', '501'/);
  assert.match(wallet, /phantom\.app\/ul\/browse/);
  assert.match(wallet, /solflare\.com\/ul\/v1\/browse/);
  assert.match(wallet, /encodeURIComponent\(appUrl\)/);
  assert.match(wallet, /encodeURIComponent\(window\.location\.origin\)/);
  assert.match(wallet, /Trust Wallet/);
  assert.match(wallet, /Phantom/);
  assert.match(wallet, /Solflare/);
  const shellStyles = read('app/terminal.css');
  assert.match(shellStyles, /wallet-mobile-links/);
  assert.match(shellStyles, /min-height:44px/);
});
