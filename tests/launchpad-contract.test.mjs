import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('launchpad public config separates cluster configs from the public Trust Wallet fee claimer', () => {
  const config = read('src/config/launchpad.ts');
  const configReader = read('lib/server/launchpad-config.ts');
  assert.match(config, /export const DEVNET_DBC_CONFIG = ''/);
  assert.match(config, /export const MAINNET_DBC_CONFIG = ''/);
  assert.match(config, /export const PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr'/);
  assert.match(config, /export const ACTIVE_CLUSTER: SolanaCluster[\s\S]*'devnet'/);
  assert.match(config, /export function getActiveDbcConfig/);
  assert.match(config, /export function getRpcUrl/);
  assert.match(config, /export function getPublicRpcUrl/);
  assert.match(config, /https:\/\/api\.devnet\.solana\.com/);
  assert.match(config, /https:\/\/api\.mainnet-beta\.solana\.com/);
  assert.doesNotMatch(config, /NEXT_PUBLIC_SOLANA_RPC_URL|process\.env\.SOLANA_RPC_URL/);
  assert.match(config, /tokenSupply: '1000000000'/);
  assert.match(config, /tokenDecimals: 6/);
  assert.match(config, /migrationQuoteThresholdLamports: '35000000000'/);
  assert.match(config, /initialVirtualMarketCapTargetSol: '18'/);
  assert.match(config, /graduationMarketCapTargetSol: '128.5243'/);
  assert.match(configReader, /matchesSolTarget\(curveMarketCaps\.graduationMarketCapSol, LAUNCHPAD_TARGETS\.graduationMarketCapTargetSol\)/);
  assert.match(configReader, /requested approximately 128\.5243 SOL graduation market cap/);
  assert.doesNotMatch(configReader, /125 SOL graduation market cap/);
  assert.match(config, /feeSchedulerMode: 'EXPONENTIAL'/);
  assert.match(config, /initialFeeBps: 2000/);
  assert.match(config, /steadyFeeBps: 100/);
  assert.match(config, /exponentialFeeSlots: 120/);
  assert.match(config, /exponentialReductionFactor: 247/);
});

test('launchpad runtime reads only existing Helius and Pinata secrets', () => {
  const env = read('.env.example');
  const solPrice = read('lib/server/sol-usd.ts');
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const poolRoute = read('app/api/pools/route.ts');
  const rpc = read('lib/server/launchpad-rpc.ts');
  const metadata = read('lib/server/launchpad-metadata.ts');
  const cliRpc = read('scripts/lib/helius-rpc.ts');
  const shell = read('components/TerminalShell.tsx');
  assert.match(read('src/config/launchpad.ts'), /HELIUS_RPC_URL/);
  assert.match(read('src/config/launchpad.ts'), /HELIUS_API_KEY/);
  assert.match(rpc, /getRpcUrl\(\)/);
  assert.match(rpc, /getRpcUrl\(\)/);
  assert.match(read('scripts/lib/helius-rpc.ts'), /getRpcUrl\(\)/);
  assert.match(read('components/Providers.tsx'), /getPublicRpcUrl\(\)/);
  assert.match(read('components/Providers.tsx'), /activeChain/);
  assert.match(read('components/WalletConnectionControl.tsx'), /ACTIVE_CHAIN/);
  assert.match(shell, /href=\"\/coins\"/);
  assert.match(shell, /SOLANA \{ACTIVE_CLUSTER === 'devnet' \? 'DEVNET' : 'MAINNET'\}/);
  assert.match(metadata, /PINATA_JWT/);
  assert.match(env, /HELIUS_RPC_URL=/);
  assert.match(env, /HELIUS_API_KEY=/);
  assert.match(env, /PINATA_JWT=/);
  assert.doesNotMatch(env, /JUPITER_API_KEY|WEBACY_API_KEY|METEORA_DBC_CONFIG_ADDRESS|SOLANA_RPC_URL/);
  assert.doesNotMatch(env, /VERCEL_(?:TOKEN|ORG_ID|PROJECT_ID)=/);
  assert.match(solPrice, /api\.dexscreener\.com\/tokens\/v1\/solana/);
  assert.match(read('lib/sol-usd-price.ts'), /quoteIsSol/);
  assert.match(read('lib/sol-usd-price.ts'), /baseIsSol/);
  assert.match(poolRoute, /getAssetBatch/);
  assert.doesNotMatch(discovery, /\/api\/markets/);
  assert.match(cliRpc, /getRpcUrl\(\)/);
  assert.doesNotMatch(rpc + metadata + cliRpc, /process\.env\.(?:DBC_CONFIG_ADDRESS|PARTNER_FEE_CLAIMER|PARTNER_PRIVATE_KEY|DATABASE_URL)/);
});

test('Meteora SDK, DAMM v2 SDK and chart dependencies are pinned without WalletConnect', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies['@meteora-ag/dynamic-bonding-curve-sdk'], '2.0.1');
  assert.equal(pkg.dependencies['@meteora-ag/cp-amm-sdk'], '1.5.1');
  assert.equal(pkg.dependencies['lightweight-charts'], '5.4.0');
  assert.ok(pkg.dependencies['bn.js']);
  assert.ok(pkg.dependencies['decimal.js']);
  assert.ok(pkg.dependencies['@solana/web3.js']);
  assert.ok(pkg.devDependencies['@types/bn.js']);
  assert.equal(pkg.dependencies['@solana/wallet-adapter-walletconnect'], undefined);
  assert.equal(pkg.dependencies['@solana/wallet-adapter-wallets'], undefined);
});

test('candles API exposes real interval OHLCV and the client refreshes without fabricated data', () => {
  const api = read('app/api/pools/[mint]/candles/route.ts');
  const chart = read('components/LaunchpadCandlestickChart.tsx');
  assert.match(api, /getSignaturesForAddress/);
  assert.match(api, /getTransaction/);
  assert.match(api, /preTokenBalances/);
  assert.match(api, /postTokenBalances/);
  assert.match(api, /'1m': 60/);
  assert.match(api, /'5m': 300/);
  assert.match(api, /'15m': 900/);
  assert.match(api, /'1h': 3_600/);
  assert.match(api, /awaiting_first_trade/);
  assert.match(chart, /autoSize: true/);
  assert.match(chart, /window\.setInterval\(.*5_000/);
  assert.match(chart, /CandlestickSeries/);
  assert.match(chart, /HistogramSeries/);
});

test('no unapproved partner private key is introduced into operator scripts', () => {
  const init = read('scripts/init-config.ts');
  const claim = read('scripts/claim-fees.ts');
  const migrate = read('scripts/manual-migrate.ts');
  assert.doesNotMatch(init + claim + migrate, /process\.env\.[A-Z_]*PRIVATE_KEY/);
  assert.match(init, /--submit/);
  assert.match(init, /client\.partner\.createConfig2/);
  assert.match(init, /simulateTransaction/);
  assert.match(init, /sendAndConfirmTransaction/);
  assert.match(claim, /PARTNER_FEE_CLAIMER/);
  assert.match(claim, /client\.partner\.claimPartnerTradingFee/);
  assert.match(claim, /simulateTransaction/);
  assert.match(claim, /sendAndConfirmTransaction/);
  assert.match(migrate, /client\.migration\.migrateToDammV2/);
  assert.match(migrate, /simulateTransaction/);
  assert.match(migrate, /sendAndConfirmTransaction/);
});

test('Devnet funding falls through to the documented on-chain proof-of-work faucet', () => {
  const devnet = read('scripts/devnet-e2e.ts');
  assert.match(devnet, /pow_faucet_only/);
  assert.match(devnet, /discoverPowFaucets/);
  assert.match(devnet, /claimPowReward/);
  assert.match(devnet, /getMultipleAccountsInfo/);
  assert.match(devnet, /const difficulties = \[1, 2, 3\]/);
  assert.match(devnet, /10_000_000n/);
  assert.match(devnet, /20_000_000n/);
  assert.match(devnet, /50_000_000n/);
  assert.match(devnet, /100_000_000n/);
  assert.match(devnet, /500_000_000n/);
  assert.doesNotMatch(devnet, /connection\.getProgramAccounts\(/);
  assert.match(devnet, /POW_MAX_CLAIMS/);
  assert.match(devnet, /429|rate.?limit/i);
  assert.match(devnet, /signer\.secretKey\.fill\(0\)/);
  assert.match(devnet, /payer\.secretKey\.fill\(0\)/);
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

test('migrated pool LP locks require decoded DAMM v2 positions and position-NFT custody verification', () => {
  const detail = read('app/api/pools/[mint]/route.ts');
  const card = read('components/LaunchpadDiscoveryTerminal.tsx');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  const lockDecoder = read('lib/server/damm-v2-lock.ts');
  assert.ok(detail.includes('verifyDammV2PermanentLock'));
  assert.ok(detail.includes("lpLock: pool.migrated ? (lockVerification?.state === 'verified_locked' ? 'locked' : 'unverified')"));
  assert.ok(detail.includes('lpLockVerification: lockVerification'));
  assert.ok(card.includes('LP lock verification pending'));
  assert.ok(warRoom.includes('shown as unverified until the DAMM v2 position/escrow accounts are independently decoded'));
  assert.ok(lockDecoder.includes('permanentLockedLiquidity'));
  assert.ok(lockDecoder.includes('unlockedLiquidity.isZero()'));
  assert.ok(lockDecoder.includes('vestedLiquidity.isZero()'));
  assert.ok(lockDecoder.includes('derivePositionNftAccount'));
  assert.ok(lockDecoder.includes('custodyTokenAmount === 1n'));
  assert.ok(warRoom.includes('navigator.clipboard.writeText(mint)'));
  assert.ok(warRoom.includes('?cluster=devnet'));
  assert.ok(!card.includes('100% LP Locked'));
});

test('image bytes upload directly to Pinata using a signed URL; the Pinata JWT stays server-side', () => {
  const metadata = read('lib/server/launchpad-metadata.ts');
  const studio = read('components/LaunchpadCreateCoin.tsx');
  const api = read('app/api/upload-metadata/route.ts');
  assert.match(metadata, /uploads\.pinata\.cloud\/v3\/files\/sign/);
  assert.match(metadata, /max_file_size: totalBytes/);
  assert.match(metadata, /allow_mime_types: \[mimeType\]/);
  assert.match(metadata, /expires: expiresInSeconds/);
  assert.match(studio, /fetch\(authorization\.uploadUrl/);
  assert.doesNotMatch(studio, /Authorization:\s*['"]Bearer/);
  assert.match(api, /PINATA_JWT|createLaunchpadImageUploadUrl/);
});

test('compatibility DBC status route never serializes raw BigInt PoolConfig fields', () => {
  const route = read('app/api/meteora-dbc/status/route.ts');
  assert.match(route, /cliffFeeNumerator\.toString\(\)/);
  assert.match(route, /periodFrequency\.toString\(\)/);
  assert.match(route, /reductionFactor\.toString\(\)/);
  assert.doesNotMatch(route, /\.\.\.snapshot\.config/);
});

test('transaction surfaces fail closed when no verified active PoolConfig is configured', () => {
  const config = read('lib/server/launchpad-config.ts');
  const launchStudio = read('components/LaunchpadCreateCoin.tsx');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  const rewards = read('components/LaunchpadRewards.tsx');
  const portfolio = read('components/LaunchpadPortfolio.tsx');
  assert.match(config, /launchTransactionsEnabled: true/);
  assert.match(launchStudio, /DEVNET_DBC_CONFIG/);
  assert.match(warRoom, /executeMeteoraTransaction/);
  assert.match(rewards, /buildMeteoraCreatorFeeClaim/);
  assert.match(portfolio, /disabled/);
});
