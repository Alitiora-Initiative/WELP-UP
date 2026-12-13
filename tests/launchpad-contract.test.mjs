import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('launchpad public config is non-secret and remains empty until on-chain initialization', () => {
  const config = read('src/config/launchpad.ts');
  assert.match(config, /export const DBC_CONFIG_ADDRESS = ''/);
  assert.match(config, /export const PARTNER_FEE_CLAIMER = ''/);
  assert.match(config, /tokenSupply: '1000000000'/);
  assert.match(config, /tokenDecimals: 6/);
  assert.match(config, /migrationQuoteThresholdLamports: '35000000000'/);
  assert.match(config, /initialVirtualMarketCapTargetSol: '18'/);
  assert.match(config, /graduationMarketCapTargetSol: '125'/);
  assert.match(config, /feeSchedulerMode: 'EXPONENTIAL'/);
  assert.match(config, /initialFeeBps: 2000/);
  assert.match(config, /steadyFeeBps: 100/);
  assert.match(config, /exponentialFeeSlots: 120/);
  assert.match(config, /exponentialReductionFactor: 247/);
});

test('launchpad runtime reads only existing Helius and Pinata secrets', () => {
  const rpc = read('lib/server/launchpad-rpc.ts');
  const metadata = read('lib/server/launchpad-metadata.ts');
  const cliRpc = read('scripts/lib/helius-rpc.ts');
  assert.match(rpc, /HELIUS_RPC_URL/);
  assert.match(rpc, /HELIUS_API_KEY/);
  assert.match(metadata, /PINATA_JWT/);
  assert.match(cliRpc, /HELIUS_RPC_URL/);
  assert.match(cliRpc, /HELIUS_API_KEY/);
  assert.doesNotMatch(rpc + metadata + cliRpc, /process\.env\.(?:DBC_CONFIG_ADDRESS|PARTNER_FEE_CLAIMER|PARTNER_PRIVATE_KEY|DATABASE_URL)/);
});

test('no unapproved partner private key is introduced into operator scripts', () => {
  const init = read('scripts/init-config.ts');
  const claim = read('scripts/claim-fees.ts');
  const migrate = read('scripts/manual-migrate.ts');
  assert.doesNotMatch(init + claim + migrate, /PARTNER_PRIVATE_KEY|process\.env\.[A-Z_]*PRIVATE_KEY/);
  assert.match(init, /does not load or create a PARTNER_PRIVATE_KEY/);
  assert.match(claim, /claimsSubmitted: false/);
  assert.match(migrate, /migrationSubmitted: false/);
});

test('pool routes use the requested short cache and no database runtime', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');
  assert.match(pools, /s-maxage=5, stale-while-revalidate=10/);
  assert.match(detail, /s-maxage=5, stale-while-revalidate=10/);
  assert.match(portfolio, /s-maxage=5, stale-while-revalidate=10/);
  assert.doesNotMatch(pools + detail + portfolio, /prisma|supabase|postgres|mongodb|mongoose/i);
});

test('migrated pool LP locks are not claimed without DAMM v2 position verification', () => {
  const detail = read('app/api/pools/[mint]/route.ts');
  const card = read('components/LaunchpadDiscoveryTerminal.tsx');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  assert.match(detail, /lpLock: pool\.migrated \? 'unverified'/);
  assert.match(card, /LP lock verification pending/);
  assert.match(warRoom, /permanent-lock positions require independent DAMM v2 position\/escrow verification/i);
  assert.doesNotMatch(card, /100% LP Locked/);
});

test('all transaction signing paths remain disabled until the release gate passes', () => {
  const config = read('lib/server/launchpad-config.ts');
  const launchStudio = read('components/LaunchpadCreateCoin.tsx');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  const rewards = read('components/LaunchpadRewards.tsx');
  const portfolio = read('components/LaunchpadPortfolio.tsx');
  assert.match(config, /launchTransactionsEnabled: false/);
  assert.match(launchStudio, /Pool creation is not enabled yet/);
  assert.match(warRoom, /disabled/);
  assert.match(rewards, /Claim disabled/);
  assert.match(portfolio, /disabled/);
});
