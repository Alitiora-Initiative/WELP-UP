import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');


test('manual Stage 1 certification uses a persistent Devnet signer and the 0.05 SOL funding gate', () => {
  const workflow = read('.github/workflows/devnet-stage1-e2e.yml');
  const e2e = read('scripts/devnet-e2e.ts');
  const bootstrap = read('scripts/bootstrap-devnet-test-keypair.ts');
  const candles = read('app/api/pools/[mint]/candles/route.ts');
  assert.match(workflow, /HELIUS_API_KEY:\s*\$\{\{\s*secrets\.HELIUS_API_KEY\s*\}\}/);
  assert.match(workflow, /DEVNET_TEST_KEYPAIR:\s*\$\{\{\s*secrets\.DEVNET_TEST_KEYPAIR\s*\}\}/);
  assert.match(workflow, /id: e2e[\s\S]*?env:[\s\S]*?DEVNET_TEST_KEYPAIR:\s*\$\{\{\s*secrets\.DEVNET_TEST_KEYPAIR\s*\}\}/);
  assert.doesNotMatch(workflow.match(/jobs:[\s\S]*?steps:/)?.[0] ?? '', /DEVNET_TEST_KEYPAIR/);
  assert.match(workflow, /api\/pools\/\$MINT\/candles/);
  assert.match(e2e, /process\.env\.DEVNET_TEST_KEYPAIR/);
  assert.match(e2e, /Keypair\.fromSecretKey/);
  assert.match(e2e, /MINIMUM_FUNDING_LAMPORTS = 50_000_000n/);
  assert.match(e2e, /FIRST_BUY_LAMPORTS = 5_000_000n/);
  assert.match(e2e, /FOLLOW_UP_BUY_LAMPORTS = 5_000_000n/);
  assert.match(e2e, /new URL\('https:\/\/devnet\.helius-rpc\.com\/'\)/);
  assert.match(e2e, /new URL\('https:\/\/api\.devnet\.solana\.com\/'\)/);
  assert.match(e2e, /searchParams\.set\('api-key', apiKey\)/);
  assert.match(bootstrap, /SECRET_NAME = 'DEVNET_TEST_KEYPAIR'/);
  assert.match(bootstrap, /runGh\(\['secret',\s*'set',\s*SECRET_NAME/);
  assert.match(bootstrap, /secretBytes|secretKey/);
  assert.match(candles, /getPoolDetail|detailResponse/);
  assert.match(candles, /candles/);
});

test('launchpad public config keeps Devnet/Mainnet PoolConfig separation and Mainnet fee claimer', () => {
  const config = read('src/config/launchpad.ts');
  const launchStudio = read('components/LaunchpadCreateCoin.tsx');
  const devnetConfig = config.match(/export const DEVNET_DBC_CONFIG = '([^']*)'/);
  assert.ok(devnetConfig, 'DEVNET_DBC_CONFIG must remain a public cluster-specific constant');
  const devnetTitanConfig = config.match(/export const DEVNET_TITAN_DBC_CONFIG = '([^']*)'/);
  assert.ok(devnetTitanConfig, 'DEVNET_TITAN_DBC_CONFIG must remain a public cluster-specific constant');
  assert.ok(devnetTitanConfig[1] === '' || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(devnetTitanConfig[1]));
  assert.ok(
    devnetConfig[1] === '' || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(devnetConfig[1]),
    'DEVNET_DBC_CONFIG must be empty before certification or a valid Base58 public key afterwards',
  );
  assert.match(config, /export const MAINNET_DBC_CONFIG = ''/);
  assert.match(config, /export const MAINNET_TITAN_DBC_CONFIG = ''/);
  assert.match(config, /export const MAINNET_TITAN_DBC_CONFIG = ''/);
  assert.match(config, /export const PARTNER_FEE_CLAIMER = 'Dj3VK38zpxx1uhbt8DjuWGuSvt14aSfJGR9yQfNxRscr'/);
  assert.match(config, /export const ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta'/);
  assert.match(config, /export function getActiveDbcConfig/);
  assert.match(config, /export function getDbcConfigForTier/);
  assert.match(config, /export function getRpcUrl/);
  assert.doesNotMatch(config, /NEXT_PUBLIC_SOLANA_RPC_URL|process\.env\.SOLANA_RPC_URL/);
  assert.match(config, /tokenSupply: '1000000000'/);
  assert.match(config, /tokenDecimals: 6/);
  assert.match(config, /migrationQuoteThresholdLamports: '14617236932'/);
  assert.match(config, /initialVirtualMarketCapTargetSol: '18'/);
  assert.match(config, /graduationMarketCapTargetSol: '35'/);
  assert.match(config, /feeSchedulerMode: 'CREATOR_SELECTABLE'/);
  assert.match(config, /activationType: 'TIMESTAMP'/);
  assert.match(config, /initialFeeBps: 9900/);
  assert.match(config, /minEndingFeeBps: 100/);
  assert.match(config, /maxEndingFeeBps: 500/);
  assert.ok(launchStudio.includes('Custom (up to 5%)'));
  assert.match(launchStudio, /antiSniperMaxEndingFeeBps/);
  assert.doesNotMatch(launchStudio, /up to 15%|1%–15%/);
  assert.ok(launchStudio.includes('isValidFirstBuyAmount(firstBuySol)'));
  assert.ok(launchStudio.includes('min=\"0.000000001\"'));
  assert.match(config, /minDurationSeconds: 60/);
  assert.match(config, /maxDurationSeconds: 300/);
  assert.doesNotMatch(config, /exponentialFeeSlots|exponentialReductionFactor|feeSchedulerMode: 'EXPONENTIAL'/);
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
  assert.match(rpc, /HELIUS_RPC_URL/);
  assert.match(rpc, /HELIUS_API_KEY/);
  assert.match(rpc, /getRpcUrl\(\)/);
  assert.match(rpc, /api\.mainnet-beta\.solana\.com/);
  assert.match(rpc, /Both clusters have an official public RPC fallback/);
  assert.match(shell, /href: '\/coins'/);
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
  assert.match(cliRpc, /HELIUS_RPC_URL/);
  assert.match(cliRpc, /HELIUS_API_KEY/);
  assert.doesNotMatch(rpc + metadata + cliRpc, /process\.env\.(?:DBC_CONFIG_ADDRESS|PARTNER_FEE_CLAIMER|PARTNER_PRIVATE_KEY|DATABASE_URL)/);
});

test('no unapproved partner private key is introduced into operator scripts', () => {
  const init = read('scripts/init-config.ts');
  const claim = read('scripts/claim-fees.ts');
  const migrate = read('scripts/manual-migrate.ts');
  assert.doesNotMatch(init + claim + migrate, /process\.env\.[A-Z_]*PRIVATE_KEY/);
  assert.match(init, /never loads a wallet secret or signs a transaction/);
  assert.match(claim, /claimsSubmitted: false/);
  assert.match(migrate, /migrationSubmitted: false/);
});

test('pool routes use the requested short cache and no database runtime', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');
  assert.match(pools, /s-maxage=30, stale-while-revalidate=60, stale-if-error=300/);
  assert.match(pools, /status: 503/);
  assert.match(pools, /rpcError\?\.status === 429 \? 503/);
  assert.match(detail, /s-maxage=30, stale-while-revalidate=60/);
  assert.match(portfolio, /s-maxage=5, stale-while-revalidate=10/);
  assert.doesNotMatch(pools + detail + portfolio, /prisma|supabase|postgres|mongodb|mongoose/i);
});

test('migrated pool LP locks are not claimed without DAMM v2 position verification', () => {
  const detail = read('app/api/pools/[mint]/route.ts');
  const card = read('components/LaunchpadDiscoveryTerminal.tsx');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  assert.match(detail, /lpLock: pool\.migrated \? 'unverified'/);
  assert.match(card, /Position and escrow data not verified/);
  assert.match(warRoom, /shown as unverified until the DAMM v2 position\/escrow accounts are independently decoded/i);
  assert.match(warRoom, /navigator\.clipboard\.writeText\(mint\)/);
  assert.match(warRoom, /\?cluster=devnet/);
  assert.doesNotMatch(card, /100% LP Locked/);
});

test('image bytes upload directly to Pinata using a signed URL; the Pinata JWT stays server-side', () => {
  const metadata = read('lib/server/launchpad-metadata.ts');
  const studio = read('components/LaunchpadCreateCoin.tsx');
  const api = read('app/api/upload-metadata/route.ts');
  assert.match(metadata, /uploads\.pinata\.cloud\/v3\/files\/sign/);
  assert.match(metadata, /max_file_size: maxSignedUploadBytes/);
  assert.match(metadata, /allow_mime_types: \[mimeType\]/);
  assert.match(metadata, /expires: expiresInSeconds/);
  assert.match(studio, /const uploadUrl = typeof authorizationRecord\?\.uploadUrl === 'string'/);
  assert.match(studio, /fetch\(uploadUrl/);
  assert.match(studio, /metadataErrorMessage\(/);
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

test('partner Admin copy distinguishes shared config setup from creator token launches', () => {
  const admin = read('components/MainnetConfigApproval.tsx');
  assert.match(admin, /These partner-owned configs do not launch tokens/);
  assert.match(admin, /Creator-owned configs use a separate flow/);
  assert.match(admin, /BLITZ INITIALIZED · SETUP CLOSED/);
  assert.match(admin, /View itemized Blitz initialization expenses/);
  assert.doesNotMatch(admin, /Check existing config & prepare Blitz/);
  assert.match(admin, /TITAN INITIALIZED · SETUP CLOSED/);
  assert.match(admin, /View itemized Titan initialization expenses/);
  assert.doesNotMatch(admin, /Check existing config & prepare Titan/);
  assert.doesNotMatch(admin, /Mainnet creator launches remain disabled/);
});

test('Mainnet creator launch is enabled with exact quotes and explicit wallet approval', () => {
  const config = read('lib/server/launchpad-config.ts');
  const launchStudio = read('components/LaunchpadCreateCoin.tsx');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const quotes = read('lib/launchpad/transaction-cost-quote.ts');
  const launchConfig = read('src/config/launchpad.ts');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  const rewards = read('components/LaunchpadRewards.tsx');
  const portfolio = read('components/LaunchpadPortfolio.tsx');
  assert.match(config, /launchTransactionsEnabled: false/);
  assert.match(launchStudio, /prepareWelpLaunchConfig/);
  assert.match(launchStudio, /prepareWelpLaunchPool/);
  assert.match(launchStudio, /LiveCostBreakdown/);
  assert.match(launchStudio, /Launch a token/);
  assert.match(launchStudio, /Launch token \+ first buy/);
  assert.doesNotMatch(launchStudio, /0\.008185|0\.015004|0\.033189|estimatedLaunchSubtotalSol/);
  assert.match(launchStudio, /MAINNET_CREATOR_LAUNCHES_ENABLED/);
  assert.match(launchConfig, /MAINNET_CREATOR_LAUNCHES_ENABLED = true/);
  assert.match(transactions, /quoteSolanaTransactionCosts/);
  assert.match(quotes, /connection\.getFeeForMessage/);
  assert.match(quotes, /getMinimumBalanceForRentExemption/);
  assert.match(quotes, /getFeeForMessage/);
  assert.match(quotes, /simulateTransaction/);
  assert.match(quotes, /preBalances/);
  assert.match(quotes, /postBalances/);
  assert.match(transactions, /client\.creator\.createPoolWithFirstBuy/);
  assert.match(transactions, /METAPLEX_TOKEN_METADATA_CREATE_FEE_LAMPORTS/);
  assert.match(transactions, /New Metaplex token metadata account/);
  assert.match(launchStudio, /Metaplex Token Metadata creation fee/);
  assert.match(transactions, /MAINNET_CREATOR_LAUNCHES_ENABLED/);
  assert.match(transactions, /signMeteoraLegacyTransaction/);
  assert.match(transactions, /signAndSendMeteoraTransaction/);
  assert.match(transactions, /claimPartnerTradingFee/);
  assert.match(transactions, /claimCreatorTradingFee/);
  assert.match(transactions, /mint\.mintAuthority !== null/);
  assert.match(transactions, /mint\.freezeAuthority !== null/);
  assert.match(warRoom, /Mainnet DBC buys and sells use live quotes/);
  assert.doesNotMatch(warRoom, /executeWelpSwap/);
  assert.match(warRoom, /claimWelpPoolFee/);
  assert.match(rewards, /claimWelpPoolFee/);
  assert.match(rewards, /function canClaim/);
  assert.match(rewards, /isMainnetDbcFeeClaimAllowed\(pool\.poolAddress, walletAddress, pool\.baseMint, type\)/);
  assert.match(rewards, /This section includes only verified pools where your connected wallet is the original on-chain creator/);
  assert.match(rewards, /configured WELP partner wallet can claim it on every verified, non-migrated pool/);
  assert.match(rewards, /fetch\('\/api\/pools\?fresh=1'/);
  assert.match(rewards, /if \(!feedComplete \|\| !walletAddress\) return false/);
  assert.match(rewards, /PLATFORM WALLET/);
  assert.match(rewards, /Read-only for visitors/);
  assert.match(portfolio, /Mainnet DBC buys and sells are available only for verified, non-graduated pools/);
  assert.doesNotMatch(portfolio, /Selling unavailable in this release|disabled WELP order preview only/);
  assert.doesNotMatch(portfolio, /<button disabled[^>]*>.*Sell/s);
});

test('discovery does not advertise quick buys before trading is enabled', () => {
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  assert.doesNotMatch(discovery, /QUICK_BUY_PRESETS|wl-quickbuy|buySize|View Chart &amp; Trade|\?buy=/);
  assert.match(discovery, /View token details/);
  assert.match(discovery, /LEADING ACTIVE CURVE/);
});

test('browser wallet client and wallet picker follow the active WELP cluster', () => {
  const providers = read('components/Providers.tsx');
  const wallet = read('components/WalletConnectionControl.tsx');
  assert.match(providers, /activeChain = 'solana:mainnet'/);
  assert.match(providers, /getPublicRpcUrl\('mainnet-beta'\)/);
  assert.match(providers, /walletSigner\(\{ chain: activeChain \}\)/);
  assert.match(wallet, /ACTIVE_CHAIN/);
  assert.match(wallet, /wallet\.chains\.includes\(ACTIVE_CHAIN\)/);
  assert.match(wallet, /ACTIVE_NETWORK_LABEL = 'Solana Mainnet'/);
});

test('retired legacy URLs redirect to the active launchpad and are excluded from the sitemap', () => {
  const config = read('next.config.ts');
  const sitemap = read('app/sitemap.ts');
  const metadata = read('app/layout.tsx');
  assert.match(config, /async redirects\(\)/);
  for (const route of ['/markets', '/signals', '/swap', '/vault', '/agent', '/automation', '/risk-dashboard']) {
    assert.ok(config.includes(route), route + ' must redirect to the active launchpad');
  }
  assert.match(sitemap, /'\/coins'/);
  assert.match(sitemap, /'\/launch'/);
  assert.doesNotMatch(sitemap, /'\/markets'|'\/signals'|'\/automation'|'\/agent'|'\/vault'/);
  assert.match(metadata, /Solana DBC Launchpad/);
  assert.doesNotMatch(metadata, /Solana Market Console|Jupiter|market scanner/);
});
test('WELP revenue model keeps the 0.01 SOL pool fee and separate partner creation-fee claim', () => {
  const builder = read('lib/launchpad/meteora-config.ts');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const rewards = read('components/LaunchpadRewards.tsx');
  const pools = read('app/api/pools/route.ts');
  const docs = read('docs/LAUNCH_TIERS.md');
  assert.match(builder, /poolCreationFeeLamports: '10000000'/);
  assert.match(builder, /partnerPoolCreationFeeLamports: '9000000'/);
  assert.match(builder, /meteoraPoolCreationFeeLamports: '1000000'/);
  assert.match(builder, /creatorTradingFeePercent: 50/);
  assert.match(transactions, /client\.partner\.claimPartnerPoolCreationFee\(/);
  assert.match(transactions, /claimType: 'creator' \| 'partner' \| 'partner_creation'/);
  assert.match(pools, /poolCreationFeeRaw: snapshot\.config\.poolCreationFeeRaw\.toString\(\)/);
  assert.match(rewards, /Claim WELP pool-creation fee/);
  assert.match(rewards, /WELP PARTNER TRADING FEES ACCRUED/);
  assert.match(rewards, /POOL-CREATION FEE \(CONFIGURED\)/);
  assert.match(rewards, /WELP PARTNER SHARE \(90%\)/);
  assert.match(rewards, /Claim status: not yet claimed on-chain/);
  assert.match(rewards, /Claim status: already claimed on-chain/);
  assert.match(pools, /partnerPoolCreationFeeClaimed: \(pool\.creationFeeBits & 0b10\) !== 0/);
  assert.match(rewards, /not an accrued trading-fee balance or automatic wallet payment/);
  assert.match(rewards, /Configured WELP partner share basis \(not yet received\)/);
  assert.match(docs, /0\.01 SOL per pool creation/);
  assert.match(docs, /0\.009 SOL/);
  assert.match(docs, /0\.001 SOL/);
  assert.match(docs, /40% of gross fees to creator and 40% to partner/);
});

test('Stage 1 verifies disabled on-chain DBC dynamic fees using the initialized byte', () => {
  const e2e = read('scripts/devnet-e2e.ts');
  assert.match(e2e, /const dynamicFee = config\.poolFees\.dynamicFee/);
  assert.match(e2e, /if \(!dynamicFee \|\| dynamicFee\.initialized !== 0\)/);
  assert.doesNotMatch(e2e, /confirmed\.poolFees\.dynamicFee != null/);
});


test('Stage 1 recovers a previously created PoolConfig before creating another', () => {
  const e2e = read('scripts/devnet-e2e.ts');
  assert.match(e2e, /getSignaturesForAddress/);
  assert.match(e2e, /POOL_CONFIG_ACCOUNT_DISCRIMINATOR/);
  assert.match(e2e, /findRecentVerifiedDbcConfig/);
  assert.match(e2e, /createOrRecoverDbcConfig\(connection, payer, configuredAddress, 'blitz'\)/);
  assert.match(e2e, /createOrRecoverDbcConfig\(connection, payer, configuredTitanAddress, 'titan'\)/);
  assert.match(e2e, /assertWelpPoolConfig/);
  assert.ok(
    e2e.indexOf('findRecentVerifiedDbcConfig(connection, payer, client, tier)')
      < e2e.indexOf('client.partner.createConfig2({'),
    'the recent-transaction recovery check must run before creating a new PoolConfig',
  );
});

test('Stage 1 recovers a confirmed pool before creating a duplicate and retries first read-back', () => {
  const e2e = read('scripts/devnet-e2e.ts');
  assert.match(e2e, /findRecentVerifiedDbcPool/);
  assert.match(e2e, /METEORA_DBC_VIRTUAL_POOL_DISCRIMINATOR/);
  assert.match(e2e, /METEORA_DBC_TRANSFER_HOOK_POOL_DISCRIMINATOR/);
  assert.match(e2e, /state\.config\.equals\(configKey\)/);
  assert.match(e2e, /state\.creator\.equals\(payer\.publicKey\)/);
  assert.match(e2e, /state\.baseReserve\.isZero\(\)/);
  assert.match(e2e, /state\.quoteReserve\.isZero\(\)/);
  assert.match(e2e, /transaction\.meta\?\.postTokenBalances/);
  assert.match(e2e, /deriveDbcPoolAddress\(NATIVE_MINT, mint, configKey\)/);
  assert.match(e2e, /derivedPoolCandidates/);
  assert.match(e2e, /derived pool account is not visible from this RPC/);
  assert.match(e2e, /Confirmed atomic createPoolWithFirstBuy transaction/);
  assert.match(e2e, /attempt <= 10/);
  assert.match(e2e, /lastReadback=/);
  const lifecycleIndex = e2e.indexOf('async function runTierLifecycle');
  const recoveryIndex = e2e.indexOf('const recoveredPool = await findRecentVerifiedDbcPool(connection, payer, configAddress);', lifecycleIndex);
  const creationIndex = e2e.indexOf('const pool = recoveredPool ?? await createPoolWithFirstBuy', lifecycleIndex);
  assert.ok(lifecycleIndex >= 0 && recoveryIndex > lifecycleIndex && recoveryIndex < creationIndex,
    'tier-specific pool recovery must run before creating a fresh pool');
});


test('Stage 1 certification updates only the branch selected for the workflow run', () => {
  const workflow = read('.github/workflows/devnet-stage1-e2e.yml');
  assert.match(workflow, /ref: \$\{\{ github\.ref \}\}/);
  assert.match(workflow, /TARGET_BRANCH: \$\{\{ github\.ref_name \}\}/);
  assert.match(workflow, /Only the selected workflow branch was updated; main and other branches were not changed/);
  assert.match(workflow, /git push origin "HEAD:refs\/heads\/\$TARGET_BRANCH"/);
  assert.doesNotMatch(workflow, /git push origin --delete/);
  assert.doesNotMatch(workflow, /git push origin main:main/);
});


test('live coin discovery stays separate from passed Devnet certification evidence', () => {
  const coins = read('components/LaunchpadDiscoveryTerminal.tsx');
  const evidence = read('components/DevnetEvidencePage.tsx');
  const evidenceCss = read('components/devnet-evidence.css');
  const terminalCss = read('app/terminal.css');
  const terminalEvidence = terminalCss.slice(terminalCss.lastIndexOf('/* Devnet Evidence: current markup uses dark-orange certification cards. */'));
  const route = read('app/devnet-evidence/page.tsx');
  const workflow = read('.github/workflows/devnet-stage1-e2e.yml');
  assert.match(coins, /ACTIVE_CLUSTER === 'devnet' \? 'DEVNET · TEST ONLY' : 'MAINNET'/);
  assert.doesNotMatch(coins, /devnet-certifications\.json|Verified Devnet launch tests/);
  assert.match(evidence, /devnet-certifications\.json/);
  assert.match(evidence, /archive\.certifications/);
  assert.match(evidence, /record\.network\.toUpperCase\(\)/);
  assert.match(evidence, /record\.migrationBuilder\?\.status === 'passed'.*Builder passed · not submitted/);
  assert.match(evidence, /Stage 1 passed/);
  assert.match(evidence, /\?cluster=devnet/);
  assert.match(evidence, /import '\.\/devnet-evidence\.css'/);
  assert.match(evidenceCss, /\.evidence-page\s*\{/);
  assert.match(evidenceCss, /\.evidence-page-heading\s*\{/);
  assert.match(evidenceCss, /\.evidence-certification-card\s*\{/);
  assert.match(terminalEvidence, /Devnet Evidence: current markup uses dark-orange certification cards/);
  assert.match(terminalEvidence, /\.evidence-certification-card[\s\S]*?rgb\(13 15 18 \/ 94%\)/);
  assert.match(terminalEvidence, /\.evidence-pass[\s\S]*?rgb\(96 201 149 \/ 10%\)/);
  assert.match(terminalEvidence, /\.evidence-disclaimer[\s\S]*?rgb\(230 189 105 \/ 6%\)/);
  assert.match(evidence, /original-creator DBC fee claims are enabled only for eligible verified, non-migrated pools/);
  assert.doesNotMatch(evidence, /fee claims and DAMM v2 migration remain disabled/);
  assert.match(route, /DevnetEvidencePage/);
  assert.match(workflow, /Commit verified Devnet PoolConfig and public Devnet test record to the selected branch/);
  assert.match(workflow, /steps\.e2e\.outputs\.first_buy_signature/);
  assert.match(workflow, /public\/launchpad\/devnet-certifications\.json/);
  assert.match(workflow, /status: 'passed'/);
  assert.match(workflow, /migrationSubmitted: false/);
});


test('current tier docs distinguish FDV, verified reserve thresholds and legacy certification', () => {
  const tiers = read('docs/LAUNCH_TIERS.md');
  const readme = read('README.md');
  const meteora = read('docs/METEORA_DBC_INTEGRATION.md');
  assert.match(tiers, /Blitz[\s\S]*18 SOL[\s\S]*35 SOL[\s\S]*14\.617236932 SOL/);
  assert.match(tiers, /Titan[\s\S]*28 SOL[\s\S]*85 SOL[\s\S]*30\.995538807 SOL/);
  assert.match(tiers, /Zero supply and values above the hard ceiling of 1,000,000,000 are rejected/i);
  assert.match(tiers, /previous Devnet test config with a 35 SOL quote-reserve threshold is superseded/i);
  assert.match(tiers, /14\.617236932 SOL quote-reserve threshold/i);
  assert.match(tiers, /1\.00% \(100 bps\)/);
  assert.match(readme, /14\.617236932 SOL[\s\S]*quote-reserve threshold/i);
  assert.match(readme, /35 SOL DBC quote-reserve threshold[\s\S]*historical evidence only/i);
  assert.match(meteora, /B8sk5nvDhN4hjMkiqeHijDuEVQX72dprzm2nQyqyuF84/);
  assert.match(meteora, /FYvj6o93qChSM8QJxxyRZLQxCZMQmfb46w61faMTx1PC/);
  assert.match(meteora, /MAINNET_DBC_CONFIG[\s\S]*MAINNET_TITAN_DBC_CONFIG[\s\S]*remain empty/i);
  assert.doesNotMatch(meteora, /All four tier\/cluster PoolConfig constants remain empty/i);
  const config = read('src/config/launchpad.ts');
  assert.match(config, /ACTIVE_CLUSTER: SolanaCluster[\s\S]*'mainnet-beta'/);
  assert.match(config, /MAINNET_DBC_CONFIG = ''/);
  assert.match(config, /MAINNET_TITAN_DBC_CONFIG = ''/);
});;

test('discovery and portfolio scan the default tiers plus creator-specific immutable Blitz configs', () => {
  const verifier = read('lib/server/launchpad-config.ts');
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');
  assert.match(verifier, /discoverWelpLaunchpadConfigs/);
  assert.match(verifier, /getProgramAccounts/);
  assert.match(verifier, /METEORA_DBC_CONFIG_FEE_CLAIMER_OFFSET/);
  assert.match(verifier, /METEORA_DBC_CONFIG_QUOTE_MINT_OFFSET/);
  assert.match(verifier, /getSdkConfigMismatches\(decoded, 'blitz', entry\.pubkey\)/);
  assert.match(verifier, /isLegacyCertifiedDevnetConfig/);
  assert.match(verifier, /DEVNET_DBC_CONFIG/);
  assert.match(pools, /discoverWelpLaunchpadConfigs/);
  assert.match(pools, /partnerFeeClaimer: snapshot\.partnerFeeClaimer/);
  assert.match(pools, /launchTier: snapshot\.tier/);
  assert.match(detail, /discoverWelpLaunchpadConfigs/);
  assert.match(detail, /tokenDecimals: snapshot\.config\.tokenDecimals/);
  assert.match(portfolio, /discoverWelpLaunchpadConfigs/);
  assert.match(portfolio, /tier: scan\.snapshot\.tier/);
  assert.match(portfolio, /launchTier: pool\?\.tier \?\? null/);
});

test('the Devnet workflow independently certifies both Blitz and Titan pool lifecycles and API detail', () => {
  const workflow = read('.github/workflows/devnet-stage1-e2e.yml');
  const e2e = read('scripts/devnet-e2e.ts');
  assert.match(e2e, /runTierLifecycle\(/);
  assert.match(e2e, /tier: 'blitz'/);
  assert.match(e2e, /tier: 'titan'/);
  assert.match(e2e, /titanPartnerClaimSignature/);
  assert.match(e2e, /titanCreatorClaimSignature/);
  assert.match(e2e, /titanMigration/);
  assert.match(workflow, /TITAN_MINT:/);
  assert.match(workflow, /TITAN_MARKET_CAP_SOL:/);
  assert.match(workflow, /welp-titan-detail\.json/);
  assert.match(workflow, /welp-titan-candles\.json/);
  assert.match(workflow, /verifyPool\(titanMint, titanConfig, 'titan'/);
  assert.match(workflow, /TITAN_PARTNER_CLAIM_SIGNATURE/);
  assert.match(workflow, /titanFollowUpBuy/);
});

test('the next manual Devnet run exercises Titan only and reuses prior passed Blitz evidence', () => {
  const e2e = read('scripts/devnet-e2e.ts');
  const archive = read('public/launchpad/devnet-certifications.json');
  const workflow = read('.github/workflows/devnet-stage1-e2e.yml');
  assert.match(e2e, /A prior passed Blitz Devnet certification matching the current Blitz PoolConfig was not found/);
  assert.match(e2e, /Refusing to spend Devnet SOL on a second Blitz run/);
  assert.match(e2e, /const titan = await runTierLifecycle/);
  assert.doesNotMatch(e2e, /const blitz = await runTierLifecycle/);
  assert.match(e2e, /verifyPoolMathAndMigrationBuilder\([\s\S]*tier: 'blitz'/);
  assert.match(e2e, /titanPartnerClaimSignature/);
  assert.match(e2e, /titanCreatorClaimSignature/);
  assert.match(e2e, /titanMint/);
  assert.match(archive, /"status": "passed"/);
  assert.match(archive, /"network": "devnet"/);
  assert.match(workflow, /welp-titan-detail\.json/);
  assert.match(workflow, /verifyPool\(titanMint, titanConfig, 'titan'/);
});

test('Stage 1 HTTP readiness is independent from RPC-backed pool discovery', () => {
  const health = read('app/api/health/route.ts');
  const workflow = read('.github/workflows/devnet-stage1-e2e.yml');
  assert.match(health, /status:\s*'ok'/);
  assert.match(health, /service:\s*'welp-up'/);
  assert.match(health, /Cache-Control.*no-store/);
  assert.doesNotMatch(health, /launchpadRpc|getLaunchpadConfigSnapshot|HELIUS_API_KEY|HELIUS_RPC_URL/i);

  const stepStart = workflow.indexOf('      - name: Verify live pool APIs and generated candles');
  const stepEnd = workflow.indexOf('      - name: Commit verified Devnet PoolConfig and public Devnet test record to the selected branch', stepStart);
  assert.ok(stepStart >= 0 && stepEnd > stepStart, 'API verification workflow step must exist');
  const step = workflow.slice(stepStart, stepEnd);
  const readinessStart = step.indexOf('# Readiness must only prove');
  const readinessEnd = step.indexOf('          fetch_checked_api()', readinessStart);
  const readiness = step.slice(readinessStart, readinessEnd);
  assert.match(readiness, /\/api\/health/);
  assert.doesNotMatch(readiness, /\/api\/pools/);
  assert.match(step, /Meteora DBC config diagnostic/);
  assert.match(step, /welp-config-status\.json/);
  assert.match(step, /Next\.js server log/);
  assert.match(step, /fetch_checked_api "http:\/\/127\.0\.0\.1:3000\/api\/pools"/);
});

test('corrected Blitz and Titan tiers use exact Meteora SDK market-cap pairs and supported decimals', () => {
  const tiers = read('docs/LAUNCH_TIERS.md');
  const readme = read('README.md');
  const meteora = read('docs/METEORA_DBC_INTEGRATION.md');
  const builder = read('lib/launchpad/meteora-config.ts');
  const apiVerifier = read('lib/server/launchpad-config.ts');
  const config = read('src/config/launchpad.ts');
  assert.match(tiers, /Blitz[\s\S]*18 SOL[\s\S]*35 SOL[\s\S]*14\.617236932 SOL/);
  assert.match(tiers, /Titan[\s\S]*28 SOL[\s\S]*85 SOL[\s\S]*30\.995538807 SOL/);
  assert.match(tiers, /6, 7, 8 or 9/);
  assert.match(tiers, /separate immutable PoolConfig/i);
  assert.match(builder, /getPercentageSupplyOnMigration/);
  assert.match(apiVerifier, /getMigrationThresholdPrice/);
  assert.match(apiVerifier, /getMigrationBaseToken/);
  assert.match(apiVerifier, /getSdkConfigMismatches/);
  assert.doesNotMatch(builder, /config\.migrationQuoteThreshold\s*=/);
  assert.match(readme, /docs\/LAUNCH_TIERS\.md/);
  assert.match(meteora, /14[.]617236932 SOL/);
  assert.match(builder, /getFeeSchedulerParams/);
  assert.match(builder, /calculateFeeSchedulerEndingBaseFeeBps/);
  assert.match(config, /ACTIVE_CLUSTER: SolanaCluster[\s\S]*'devnet'/);
  assert.match(config, /MAINNET_DBC_CONFIG = ''/);
});


test('creator studio exposes the two immutable launch configs and configurable supply/decimals before metadata', () => {
  const studio = read('components/LaunchpadCreateCoin.tsx');
  const configIndex = studio.indexOf('01 / LAUNCH CONFIGURATION');
  const identityIndex = studio.indexOf('02 / TOKEN IDENTITY');
  assert.ok(configIndex >= 0 && identityIndex > configIndex, 'configuration selector must appear before token metadata');
  assert.ok(studio.includes('CONFIG 1') && studio.includes('BLITZ'));
  assert.ok(studio.includes('CONFIG 2') && studio.includes('TITAN'));
  assert.ok(studio.includes('Base-token decimals'));
  assert.ok(studio.includes('Whole-token supply'));
  assert.ok(studio.includes('Titan always uses exactly 1,000,000,000 tokens.'));
  assert.match(studio, /wl-tier-option--blitz/);
  assert.match(studio, /wl-tier-option--titan/);
  assert.match(studio, /wl-tier-avatar" aria-hidden="true">😎/);
  assert.match(studio, /wl-tier-arrow" aria-hidden="true"/);
  assert.match(studio, /aria-pressed=\{tier === 'blitz'\}/);
  assert.match(studio, /aria-pressed=\{tier === 'titan'\}/);
  const studioCss = read('components/launchpad-studio.css');
  assert.match(studioCss, /--tier-edge: #ff7a00/);
  assert.match(studioCss, /--tier-edge: #00eb45/);
  assert.match(studioCss, /@media \(max-width: 560px\)[\s\S]*\.wl-tier-option/);
  assert.match(studioCss, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.wl-tier-option/);
});

test('mobile wallet picker supports multiple dApp-browser handoffs and active-network discovery', () => {
  const wallet = read('components/WalletConnectionControl.tsx');
  assert.ok(wallet.includes('https://link.trustwallet.com/open_url'));
  assert.ok(wallet.includes("searchParams.set('coin_id', '501')"));
  assert.ok(wallet.includes('https://phantom.app/ul/browse/'));
  assert.ok(wallet.includes('https://solflare.com/ul/v1/browse/'));
  assert.ok(wallet.includes('https://link.metamask.io/dapp/'));
  assert.ok(wallet.includes('https://backpack.app/ul/v1/browse/'));
  assert.ok(wallet.includes('welp_wallet_connect'));
  assert.ok(wallet.includes('connectionIntentAttempted.current = true'));
  assert.ok(wallet.includes('walletIdFromName'));
  assert.ok(wallet.includes('wallet.chains.includes(ACTIVE_CHAIN)'));
  assert.ok(wallet.includes('Wallet Standard'));
});


test('token detail RPC reads are paced for the Helius Free plan and shared-cached', () => {
  const detail = read('app/api/pools/[mint]/route.ts');
  const candles = read('app/api/pools/[mint]/candles/route.ts');
  assert.match(detail, /DETAIL_TRANSACTION_BATCH_SIZE = 2/);
  assert.match(detail, /for \(const snapshot of ready\)/);
  assert.doesNotMatch(detail, /Promise\.all\(ready\.map/);
  assert.match(detail, /DETAIL_SIGNATURE_LIMIT = 20/);
  assert.match(detail, /s-maxage=30, stale-while-revalidate=60/);
  assert.match(detail, /Retry-After/);
  assert.match(candles, /s-maxage=30, stale-while-revalidate=60/);
});


test('system status reports the official Mainnet RPC fallback and optional Helius capacity', () => {
  const config = read('src/config/launchpad.ts');
  const rpc = read('lib/server/launchpad-rpc.ts');
  const status = read('app/api/status/route.ts');
  assert.match(rpc, /export function isHeliusCredentialConfigured/);
  assert.match(rpc, /api\.mainnet-beta\.solana\.com/);
  assert.match(rpc, /Both clusters have an official public RPC fallback/);
  assert.match(config, /return 'https:\/\/api\.mainnet-beta\.solana\.com'/);
  assert.match(status, /name: 'Solana RPC'/);
  assert.match(status, /official public Solana Mainnet RPC fallback/i);
  assert.match(status, /name: 'Mainnet Helius RPC capacity'/);
  assert.match(status, /isHeliusCredentialConfigured/);
  assert.match(status, /MAINNET_PARTNER_INITIALIZATION_HISTORY/);
  assert.match(status, /mainnetConfigInitializationEnabled: false/);
  assert.match(status, /mainnetPartnerConfigsImmutable/);
  assert.match(status, /transactionUrl:/);
});

test('Mainnet pool and config discovery use Helius cursor pagination without a hard pool cap', () => {
  const configDiscovery = read('lib/server/launchpad-config.ts');
  const poolRoute = read('app/api/pools/route.ts');
  const directory = read('components/LaunchpadDiscoveryTerminal.tsx');
  assert.match(configDiscovery, /getProgramAccountsV2/);
  assert.match(configDiscovery, /paginationKey/);
  assert.match(configDiscovery, /usedCursors\.has\(next\)/);
  assert.match(poolRoute, /getProgramAccountsV2/);
  assert.match(poolRoute, /isHeliusCredentialConfigured\(\)/);
  assert.match(poolRoute, /do \{/);
  assert.match(poolRoute, /while \(paginationKey !== null\)/);
  assert.match(poolRoute, /usedCursors\.has\(next\)/);
  assert.doesNotMatch(poolRoute, /MAX_POOLS|discovered\.slice\(/);
  assert.match(poolRoute, /pagination: \{ provider: 'Helius getProgramAccountsV2', complete: true/);
  assert.match(directory, /directoryPageSize = 24/);
  assert.match(directory, /visibleDirectoryPools/);
  assert.match(directory, /wl-directory-pagination/);
});


test('creator Mainnet confirmation polls the private HTTP RPC and checks exact DBC simulation shapes', () => {
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const rpcPolicy = read('lib/server/creator-launch-rpc-policy.ts');
  const simulationPolicy = read('lib/server/creator-launch-simulation-policy.ts');
  assert.match(transactions, /async function waitForConfirmedSignature/);
  assert.match(transactions, /getSignatureStatuses\(/);
  assert.match(transactions, /getBlockHeight\('confirmed'\)/);
  assert.doesNotMatch(transactions, /internal\.connection\.confirmTransaction/);
  assert.match(transactions, /Do not retry; inspect this signature first/);
  assert.match(rpcPolicy, /validateCreatorLaunchSimulationTransaction/);
  assert.match(simulationPolicy, /validateCreatorConfigSimulation/);
  assert.match(simulationPolicy, /validateCreatorPoolSimulation/);
  assert.match(simulationPolicy, /deriveDbcPoolAddress/);
  assert.match(simulationPolicy, /minimumAmountOut/);
});



test('creator launch controls use orange selectively on neutral page surfaces', () => {
  const css = read('components/launchpad-studio.css');
  const themeStart = css.indexOf('/* Restrained WELP orange accents on an otherwise neutral creator page. */');
  assert.notEqual(themeStart, -1, 'Missing selective Token Launch accent layer.');
  const theme = css.slice(themeStart);

  assert.match(theme, /--wl-launch-accent:\s*#e97835/);
  assert.match(theme, /\.wl-studio-head h1 span[\s\S]*?color:\s*var\(--wl-launch-accent\)/);
  assert.match(theme, /\.wl-pin-button,[\s\S]*?background:\s*#e97835/);
  assert.match(theme, /\.wl-tier-option\.is-selected[\s\S]*?background:\s*#f5faf4/);
  assert.match(theme, /\.wl-preview-buy-button[\s\S]*?background:\s*#a8d66d/);

  assert.match(css, /\.wl-studio-panel\s*\{[\s\S]*?background:\s*#fff/);
  assert.match(css, /\.wl-studio-fields input,[\s\S]*?background:\s*#fbfcf9/);
  assert.doesNotMatch(theme, /(^|\n)html:has\(/);
  assert.doesNotMatch(theme, /(^|\n)body:has\(/);
  assert.doesNotMatch(theme, /font-weight:\s*400\s*!important/);
});


test('Mainnet DBC buy and sell cost quotes classify the closed wrapped-SOL ATA correctly', () => {
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const helperStart = transactions.indexOf('function mainnetTradeAccountHints(');
  const helperEnd = transactions.indexOf('export async function prepareWelpMainnetBuy(', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart, 'Mainnet trade rent-hint helper must exist before the buy preparation path');

  const helper = transactions.slice(helperStart, helperEnd);
  assert.match(helper, /getAssociatedTokenAddressSync\(\s*NATIVE_MINT,\s*payer,\s*false,\s*TOKEN_PROGRAM_ID/s);
  assert.match(helper, /label: 'Temporary wrapped-SOL account'/);
  assert.match(helper, /temporaryRentSpaceBytes: ACCOUNT_SIZE/);
  assert.match(helper, /expectClosed: true/);
  assert.match(helper, /label: 'WELP token account'/);

  const buyStart = transactions.indexOf('export async function prepareWelpMainnetBuy(');
  const buyEnd = transactions.indexOf('export async function submitWelpMainnetBuy(', buyStart);
  assert.ok(buyStart >= 0 && buyEnd > buyStart);
  assert.match(transactions.slice(buyStart, buyEnd), /accountHints: mainnetTradeAccountHints\(payer, baseMint\)/);

  const sellStart = transactions.indexOf('export async function prepareWelpMainnetSell(');
  const sellEnd = transactions.indexOf('export async function submitWelpMainnetSell(', sellStart);
  assert.ok(sellStart >= 0 && sellEnd > sellStart);
  assert.match(transactions.slice(sellStart, sellEnd), /accountHints: mainnetTradeAccountHints\(payer, baseMint\)/);
});
