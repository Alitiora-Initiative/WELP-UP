import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL('../' + path, import.meta.url));

test('browser wallet code never receives server credentials or wallet secrets', () => {
  const browser = [
    read('components/Providers.tsx'),
    read('components/WalletConnectionControl.tsx'),
    read('components/LaunchpadPortfolio.tsx'),
    read('components/MainnetConfigApproval.tsx'),
    read('components/LaunchpadCreateCoin.tsx'),
    read('lib/launchpad/mainnet-config-transactions.ts'),
    read('lib/launchpad/browser-transactions.ts'),
    read('lib/meteora-wallet.ts'),
  ].join('\n');
  assert.doesNotMatch(browser, /HELIUS_API_KEY|PINATA_JWT|PARTNER_PRIVATE_KEY/);
  assert.doesNotMatch(browser, /seedPhrase|mnemonic|walletExport|privateKey/i);
  assert.match(browser, /solana:mainnet/);
});

test('Helius and Pinata credentials are only accessed in server modules', () => {
  const rpc = read('lib/server/launchpad-rpc.ts');
  const metadata = read('lib/server/launchpad-metadata.ts');
  const upload = read('app/api/upload-metadata/route.ts');
  const env = read('.env.example');
  assert.match(rpc, /HELIUS_API_KEY|HELIUS_RPC_URL/);
  assert.match(metadata, /PINATA_JWT/);
  assert.match(upload, /createLaunchpadImageUploadUrl|PINATA_JWT/);
  assert.match(env, /^HELIUS_RPC_URL=/m);
  assert.match(env, /^HELIUS_API_KEY=/m);
  assert.match(env, /^PINATA_JWT=/m);
  assert.doesNotMatch(env, /NEXT_PUBLIC_.*(HELIUS|PINATA)/);
});

test('retired swap, agent, vault and multi-chain security endpoints are absent', () => {
  for (const path of [
    'app/api/order/route.ts',
    'app/api/execute/route.ts',
    'app/api/agent/route.ts',
    'app/api/webacy/route.ts',
    'app/api/markets/route.ts',
    'app/api/signals/route.ts',
    'app/api/wallet/route.ts',
    'app/api/tokens/route.ts',
    'app/api/history/route.ts',
    'app/api/leaderboard/route.ts',
    'app/api/transaction-status/route.ts',
  ]) assert.equal(exists(path), false, path + ' must remain removed');
});

test('active API routes remain server-read-only except creator metadata publication', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');
  const status = read('app/api/status/route.ts');
  const upload = read('app/api/upload-metadata/route.ts');
  const nextConfig = read('next.config.ts');
  assert.match(pools, /getLaunchpadConfigSnapshot|discoverWelpLaunchpadConfigState/);
  assert.match(detail, /getPoolDetail|decodeMeteoraPoolTelemetry/);
  assert.match(portfolio, /getProgramAccounts|getTokenAccountsByOwner/);
  assert.match(status, /mainnetEnabled: false/);
  assert.match(upload, /sign-image|complete/);
  assert.match(upload, /isSameOrigin\(request\)/);
  assert.match(upload, /checkRateLimit\(request\)/);
  assert.match(upload, /MAX_REQUEST_BODY_BYTES/);
  assert.match(upload, /Retry-After/);
  assert.match(nextConfig, /Content-Security-Policy/);
  assert.match(nextConfig, /frame-ancestors 'none'/);
  assert.match(nextConfig, /X-Content-Type-Options/);
  assert.match(nextConfig, /Referrer-Policy/);
  for (const workflow of [
    '.github/workflows/ci.yml',
    '.github/workflows/devnet-stage1-e2e.yml',
    '.github/workflows/devnet-migration-check.yml',
    '.github/workflows/devnet-funded-damm-migration.yml',
    '.github/workflows/mainnet-fee-claims-check.yml',
    '.github/workflows/sync-vercel-production-secrets.yml',
  ]) assert.doesNotMatch(read(workflow), /uses:\s*[^\s]+@(v\d|main|master)/, workflow + ' must pin every external action to a full commit SHA');
  assert.doesNotMatch(pools + detail + portfolio + status + upload, /Keypair\.fromSecretKey|PARTNER_PRIVATE_KEY/);
});
