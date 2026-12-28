import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { isValidFirstBuyAmount } from '../lib/launchpad/first-buy-amount.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const exists = (path) => existsSync(new URL('../' + path, import.meta.url));

test('public documentation describes only the Meteora DBC launchpad', () => {
  const readme = read('README.md');
  const roadmap = read('ROADMAP.md');
  const limits = read('LIMITS.md');
  const whitepaper = read('WHITEPAPER.md');
  const architecture = read('docs/ARCHITECTURE.md');
  const releaseGates = read('docs/RELEASE_GATES.md');
  const launchTiers = read('docs/LAUNCH_TIERS.md');
  const productAudit = read('docs/PRODUCT_AUDIT_FLYWHEEL_TRADE_BUDGET_2026-12-16.md');
  assert.match(readme, /Meteora Dynamic Bonding Curve/i);
  assert.match(readme, /Solana RPC/i);
  assert.match(readme, /PINATA_JWT/);
  assert.match(readme, /WELP is pinned to Solana Mainnet/i);
  assert.match(readme, /`\/launch` supports creator-owned immutable PoolConfig creation or exact reuse, plus Meteora DBC pool creation with an atomic first buy/i);
  assert.match(readme, /Mainnet DBC buys and sells remain enabled for verified non-graduated pools/i);
  assert.match(readme, /all three Mainnet DBC claim types are enabled for their exact wallet roles/i);
  assert.match(readme, /automatic migration/i);
  assert.match(readme, /WELP-managed manual migration submission.*position-fee claims remain disabled/i);
  assert.match(readme, /DAMM v2 position or escrow/);
  assert.match(roadmap, /Meteora Dynamic Bonding Curve/);
  assert.match(limits, /successful 18 December 2026 Trust Wallet receipt.*133\.996229 WLP/);
  assert.match(limits, /Claim eligible DBC trading fees as the original on-chain creator of a verified, non-migrated WELP pool/i);
  assert.match(limits, /configured WELP partner wallet can claim partner DBC trading fees across verified, non-migrated pools/);
  assert.match(limits, /WELP-managed Mainnet DAMM v2 migration submission and integrated post-migration position-fee claims/);
  assert.match(limits, /published Mainnet keeper lists an exact 10 SOL threshold for standard WSOL pools/);
  assert.match(limits, /does not establish automatic migration/);
  assert.match(limits, /Use Mainnet DBC buy\/sell on verified, non-graduated WELP pools through `\/trade`/);
  assert.match(whitepaper, /Meteora Dynamic Bonding Curve/);
  assert.match(architecture, /Meteora Dynamic Bonding Curve/);
  assert.match(releaseGates, /Completed revised Devnet lifecycle/);
  assert.match(releaseGates, /Do not schedule another Devnet lifecycle run/);
  assert.match(releaseGates, /Mainnet dual-tier promotion \(Blitz \/ Titan\)/);
  assert.match(releaseGates, /production promotion/i);
  assert.match(launchTiers, /Blitz[\s\S]*35 SOL FDV/);
  assert.match(launchTiers, /Titan[\s\S]*85 SOL FDV/);
  assert.match(productAudit, /WELP trading terminal/i);
  assert.match(productAudit, /Flywheel/i);
  assert.match(productAudit, /45\.612775739 SOL/);
  assert.match(productAudit, /no Git-triggered Vercel Preview or Production deployments/i);
  assert.match(launchTiers, /migration_quote_threshold[\s\S]*not a market-cap value/i);
  assert.match(launchTiers, /creator-owned PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled/i);
  assert.match(launchTiers, /partner-owned Mainnet Blitz PoolConfig is finalized/);
  assert.match(launchTiers, /Titan is finalized at/);
  assert.match(launchTiers, /both are locked against repeat setup/);
  assert.match(launchTiers, /archived certification includes the signed pool-creation\/first-buy.*receipts for \*\*both Blitz and Titan\*\*/i);
});



test('Mainnet trading roadmap separates enabled DBC execution from remaining real-device evidence', () => {
  const roadmap = read('ROADMAP.md');
  const launchTiers = read('docs/LAUNCH_TIERS.md');
  const releaseGates = read('docs/RELEASE_GATES.md');

  assert.match(roadmap, /quote-first Mainnet DBC buys\/sells/i);
  assert.match(roadmap, /standalone follow-up buy and independent partial and full sells/i);
  assert.doesNotMatch(roadmap, /staged interface|no quote, signing, or transaction submission is available on Mainnet/i);
  assert.doesNotMatch(roadmap, /Enable pre-graduation Mainnet DBC swap only after/i);
  assert.match(launchTiers, /One real-device Trust Wallet Mainnet creator launch and atomic first buy was confirmed on 18 December 2026/i);
  assert.match(launchTiers, /standalone DBC buy\/sell transactions.*remain separate checks/i);
  assert.match(releaseGates, /One positive real-device Trust Wallet Mainnet creator-launch plus atomic-first-buy path was confirmed on 18 December 2026/i);
  assert.match(releaseGates, /does not certify standalone DBC buys\/sells/i);
  assert.doesNotMatch(launchTiers, /Trust Wallet mobile compatibility must be verified on a real device before being advertised as tested/);
});

test('Safety and System Status describe the enabled creator launch and current Mainnet boundaries', () => {
  const safety = read('components/SafetyPage.tsx');
  const status = read('components/LaunchpadSystemStatus.tsx');

  assert.doesNotMatch(safety, /Metadata preparation is not a launch|does not mint a token, create a DBC pool/);
  assert.match(safety, /pins the token image and metadata JSON to public IPFS/);
  assert.match(safety, /atomic DBC pool-plus-positive-first-buy transaction/);
  assert.match(safety, /Creator-owned token launches and wallet-approved Mainnet DBC buys\/sells/);
  assert.match(safety, /Original-creator DBC trading-fee claims are enabled for the original creator wallet of every verified, non-migrated WELP pool/);
  assert.match(safety, /Partner DBC trading-fee and platform pool-creation-fee claims are enabled across verified pools for the configured WELP partner wallet/);
  assert.match(status, /creatorLaunchesEndToEndVerified/);
  assert.match(status, /wl-status-boundary-copy/);
  assert.match(status, /Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools/);
  assert.match(status, /Original-creator DBC trading-fee claims are enabled on every verified, non-migrated WELP pool/);
  assert.match(status, /WELP partner DBC trading-fee claims are enabled across verified, non-migrated WELP pools/);
  assert.match(status, /standard WSOL keeper rule lists a 10 SOL threshold/);
  assert.match(status, /WELP-managed manual migration submission and integrated DAMM v2 position-fee claims remain gated/);
});

test('Privacy and UX documentation describe current browser storage and trading scope', () => {
  const privacy = read('PRIVACY.md');
  const terms = read('TERMS.md');
  const ux = read('docs/FULL_SITE_UX_SYSTEM.md');
  const creator = read('components/LaunchpadCreateCoin.tsx');
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');
  const alerts = read('lib/launchpad-price-alerts.ts');
  const configApproval = read('components/MainnetConfigApproval.tsx');
  const marketRoute = read('app/api/market/[mint]/route.ts');

  assert.match(privacy, /Last updated:\*\* 28 December 2026/);
  assert.match(privacy, /welpup:creator-launch-draft:v2:<cluster>:<wallet-address>/);
  assert.match(privacy, /Each draft is stored under the connected public wallet address and network/);
  assert.match(privacy, /do not sync across devices or browsers/);
  assert.match(privacy, /not encryption/);
  assert.match(privacy, /token name, ticker, description, social URLs, selected Blitz\/Titan tier, supply, decimals, anti-sniper duration and decay mode, ending-fee choice, first-buy amount/);
  assert.doesNotMatch(privacy, /local storage for display preferences/);
  assert.match(privacy, /welp-saved-coins/);
  assert.match(privacy, /welp-saved-coin-price-alerts/);
  assert.match(privacy, /target USD price, last observed USD price and whether the target has been triggered/);
  assert.match(privacy, /welp_mainnet_config_uncertain_submission/);
  assert.match(privacy, /public transaction signature, PoolConfig address and timestamp/);
  assert.match(privacy, /does \*\*not\*\* persist live transaction quotes, temporary mint keypairs or prepared transaction drafts/);
  assert.match(privacy, /does not store wallet private keys or seed phrases in browser storage/);
  assert.match(privacy, /clearing the site's local storage/);
  assert.match(privacy, /Jupiter Price API v3/);
  assert.match(privacy, /DEX Screener/);
  assert.match(privacy, /GeckoTerminal/);
  assert.match(privacy, /Stryke is not queried or integrated in this release/);
  assert.match(terms, /Effective date:\*\* 26 December 2026/);
  assert.match(terms, /Jupiter Price API v3, DEX Screener and GeckoTerminal/);
  assert.match(terms, /not WELP DBC reserves, price oracles, or executable trade quotes/);

  assert.match(creator, /welpup:creator-launch-draft:v2/);
  assert.match(discovery, /welp-saved-coins/);
  assert.match(discovery, /welp-saved-coin-price-alerts/);
  assert.match(alerts, /lastPriceUsd: number/);
  assert.match(alerts, /triggered: boolean/);
  assert.match(configApproval, /welp_mainnet_config_uncertain_submission/);
  assert.match(configApproval, /signature: string/);
  assert.match(configApproval, /configAddress: string/);
  assert.match(configApproval, /recordedAt: string/);

  assert.match(marketRoute, /getJupiterPrice\(mint\)/);
  assert.match(marketRoute, /getDexScreenerMarket\(mint\)/);
  assert.match(marketRoute, /getGeckoTerminalMarket\(mint\)/);
  assert.match(marketRoute, /External market data is available only after WELP verifies this mint and its DBC pool/);

  assert.match(ux, /Mainnet DBC buys and sells are enabled only for verified, non-graduated WELP pools/);
  assert.match(ux, /Original-creator DBC fee claims are enabled only for the original creator/);
  assert.match(ux, /configured WELP partner wallet can claim partner DBC trading fees/);
  assert.match(ux, /warm orange/);
  assert.match(ux, /Stryke is not queried or integrated in this release/);
  assert.doesNotMatch(ux, /Mainnet trading is blocked|established lime accent|submission button must be visibly disabled/);
});

test('current security audit addendum distinguishes Git main from deployed Production', () => {
  const audit = read('docs/WEB3_SECURITY_AUDIT.md');
  const current = audit.slice(
    audit.indexOf('## Current addendum — 26 December 2026'),
    audit.indexOf('## Historical follow-up snapshot — 17 December 2026'),
  );

  assert.match(current, /Repository baseline immediately before the previous audit refresh:.*80bcc295d91634fc917554a719c5edd5e41082cd/);
  assert.match(current, /PR #202 refreshed this addendum and merged as.*0f4bfc4cf4077532cdd36828e168a5a9d90c9bb2/);
  assert.match(current, /Latest application-code baseline and post-merge validation.*1990e797f6071d8802a9740a66e9a65ac165d9bc/);
  assert.match(current, /PRs #211, #212 and #213 then made audit-only documentation, deployment-runbook and regression-test updates/);
  assert.match(current, /latest checked main-branch CI after PR #213.*51996716929/);
  assert.doesNotMatch(current, /commits ahead/);
  assert.match(current, /PR #209 merged at.*598d4988e703a14bd8dcd4a58a833c157f641cd5/);
  assert.match(current, /PR #210 merged at.*1990e797f6071d8802a9740a66e9a65ac165d9bc/);
  assert.match(current, /Main CI run.*51995030023/);
  assert.match(current, /Compare exact SHAs rather than a commit-count estimate/);
  assert.match(current, /Live SEO mismatch/);
  assert.match(current, /post-merge CI run.*51970543577/);
  assert.match(current, /Production deployment:.*898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a/);
  assert.match(current, /Merged work since the previous addendum:[\s\S]*PR #201[\s\S]*PR #202/);
  assert.match(current, /These changes are presentation, user-facing copy, route metadata and documentation regression coverage/);
  assert.match(current, /do not alter wallet signing, quote construction, transaction submission/);
  assert.match(current, /Complete controlled standalone Mainnet DBC follow-up-buy, partial-sell and full-sell receipt tests/);
  assert.match(audit, /Historical follow-up snapshot — 17 December 2026/);
});

test('current README, Production Readiness and Release Gates distinguish source from deployed release', () => {
  const readme = read('README.md');
  const readiness = read('docs/PRODUCTION_READINESS.md');
  const releaseGates = read('docs/RELEASE_GATES.md');
  const securityAudit = read('docs/WEB3_SECURITY_AUDIT.md');
  const currentInterface = readme.slice(readme.indexOf('## Interface and accessibility'));

  assert.match(readme, /Creators can launch tokens through wallet-approved creator-owned PoolConfigs and atomic pool-plus-first-buy transactions/);
  assert.match(readme, /Traders can buy and sell eligible verified, non-graduated WELP DBC pools/);
  assert.match(currentInterface, /label turns WELP orange/);
  assert.doesNotMatch(currentInterface, /label turns lime green/);
  assert.match(currentInterface, /active route uses a low-contrast orange-tinted surface/);
  assert.doesNotMatch(currentInterface, /full bright green navigation block/);

  assert.match(readiness, /Latest Production metadata check:\*\* 26 December 2026/);
  assert.match(readiness, /Latest application-code SHA checked \(PR #210\):[\s\S]*?1990e797f6071d8802a9740a66e9a65ac165d9bc/);
  assert.match(readiness, /Later PRs #211, #212 and #213 updated readiness\/security documentation, the Vercel runbook and regression tests/);
  assert.match(readiness, /latest checked main-branch CI after PR #213.*51996716929/);
  assert.doesNotMatch(readiness, /commits ahead/);
  assert.match(readiness, /route-specific Open Graph\/Twitter metadata/);
  assert.match(readiness, /SEO\/source mismatch/);
  assert.match(readiness, /Deployed Production SHA:[\s\S]*?898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a/);
  assert.match(readiness, /Vercel deployment:[\s\S]*?dpl_9bntfUMKzyb1cBiZYSe2swmfM1P7/);
  assert.match(readiness, /Source and Production are different revisions/);
  assert.doesNotMatch(readiness, /repository description and separate legacy Base44 presentation may still describe the retired product/);
  assert.match(readiness, /Branch-protection settings for .main. could not be independently verified/);

  assert.match(releaseGates, /Updated:\*\* 28 December 2026/);
  assert.match(releaseGates, /Latest verified Production baseline before the fee-claim expansion — 28 December 2026/);
  assert.match(releaseGates, /Historical verification snapshot — 26 December 2026/);
  assert.match(releaseGates, /Deployed Production[\s\S]*?898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a/);
  assert.match(releaseGates, /no scan errors and no truncated result/);
  assert.match(releaseGates, /Keeper boundary/);

  const currentAudit = securityAudit.slice(
    securityAudit.indexOf('## Current addendum — 26 December 2026'),
    securityAudit.indexOf('## Historical follow-up snapshot — 17 December 2026'),
  );
  assert.match(currentAudit, /Repository baseline immediately before the previous audit refresh/);
  assert.match(currentAudit, /PR #202 refreshed this addendum and merged as.*0f4bfc4cf4077532cdd36828e168a5a9d90c9bb2/);
  assert.match(currentAudit, /Production deployment:[\s\S]*?898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a/);
});

test('launchpad runtime uses only the existing Helius and Pinata secrets', () => {
  const env = read('.env.example');
  const config = read('src/config/launchpad.ts');
  const rpc = read('lib/server/launchpad-rpc.ts');
  const metadata = read('lib/server/launchpad-metadata.ts');
  const browser = read('components/Providers.tsx') + read('components/WalletConnectionControl.tsx');
  assert.match(config, /ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta'/);
  assert.match(config, /getPublicRpcUrl/);
  assert.match(rpc, /HELIUS_RPC_URL/);
  assert.match(rpc, /HELIUS_API_KEY/);
  assert.match(metadata, /PINATA_JWT/);
  assert.match(env, /HELIUS_RPC_URL=/);
  assert.match(env, /HELIUS_API_KEY=/);
  assert.match(env, /PINATA_JWT=/);
  assert.doesNotMatch(env, /JUPITER_API_KEY|WEBACY_API_KEY|WELP_AI_MODEL|SOLANA_RPC_URL/);
  assert.doesNotMatch(browser, /HELIUS_API_KEY|PINATA_JWT|PRIVATE_KEY|seedPhrase|mnemonic/i);
});

test('the public sitemap contains indexable routes and excludes connected-wallet dashboards', () => {
  const sitemap = read('app/sitemap.ts');
  const shell = read('components/TerminalShell.tsx');
  const portfolio = read('app/portfolio/page.tsx');
  const rewards = read('app/rewards/page.tsx');

  assert.match(sitemap, /'\/coins'/);
  assert.match(sitemap, /'\/trade'/);
  assert.match(sitemap, /'\/launch'/);
  assert.match(sitemap, /'\/liquidity'/);
  assert.match(sitemap, /'\/pool-stages'/);
  assert.match(sitemap, /'\/devnet-evidence'/);
  assert.match(sitemap, /'\/system-status'/);
  assert.doesNotMatch(sitemap, /'\/admin'|'\/portfolio'|'\/rewards'|'\/devnet\/coins'|'\/token\/\[mint\]'|'\/devnet\/token\/\[mint\]'/);

  assert.match(portfolio, /robots: \{ index: false, follow: false \}/);
  assert.match(rewards, /robots: \{ index: false, follow: false \}/);
  assert.match(shell, /href: '\/'/);
  assert.match(shell, /href: '\/coins'/);
  assert.match(shell, /href: '\/trade'/);
  assert.match(shell, /href: '\/launch'/);
  assert.doesNotMatch(shell, /href: '\/markets'|href: '\/signals'|href: '\/swap'|href: '\/vault'|href: '\/agent'/);
});

test('partner Mainnet configuration controls have a dedicated noindex route', () => {
  const admin = read('app/admin/page.tsx');
  const rewards = read('components/LaunchpadRewards.tsx');
  const shell = read('components/TerminalShell.tsx');
  assert.match(admin, /MainnetConfigApproval/);
  assert.match(admin, /index: false/);
  assert.match(rewards, /walletAddress === PARTNER_FEE_CLAIMER/);
  assert.doesNotMatch(rewards, /<MainnetConfigApproval/);
  assert.match(shell, /connected\?\.account\.address === PARTNER_FEE_CLAIMER/);
  assert.match(shell, /const visibleNavGroups: NavGroup\[\] = isPartnerAdmin/);
});

test('legacy product routes and backends are removed and redirected', () => {
  const config = read('next.config.ts');
  for (const path of [
    'app/markets/page.tsx',
    'app/signals/page.tsx',
    'app/swap/page.tsx',
    'app/vault/page.tsx',
    'app/agent/page.tsx',
    'app/automation/page.tsx',
    'app/autonomous/page.tsx',
    'app/risk-dashboard/page.tsx',
    'app/leaderboard/page.tsx',
    'app/api/agent/route.ts',
    'app/api/webacy/route.ts',
    'app/api/markets/route.ts',
    'app/api/order/route.ts',
    'app/api/execute/route.ts',
    'app/api/signals/route.ts',
    'app/api/wallet/route.ts',
    'app/api/monitoring/route.ts',
    'app/api/chart/route.ts',
    'app/api/tokens/route.ts',
    'app/api/history/route.ts',
    'app/api/leaderboard/route.ts',
    'app/api/transaction-status/route.ts',
    'components/MarketAnalyst.tsx',
    'components/AiAutomationWatch.tsx',
    'components/VaultPage.tsx',
    'components/WebacyRiskConsole.tsx',
    'lib/market-scoring.ts',
    'lib/market-analyst.ts',
    'lib/vault-client.ts',
    'lib/jupiter.ts',
    'lib/signals.ts',
    'lib/server/webacy.ts',
    'programs/vault/src/lib.rs',
    'programs/launchpad/src/lib.rs',
    'Anchor.toml',
    '.github/workflows/anchor-sbf.yml',
  ]) assert.equal(exists(path), false, path + ' should not be part of the launchpad');

  assert.match(config, /async redirects\(\)/);
  assert.match(config, /'\/markets'/);
  assert.match(config, /'\/vault'/);
});

test('the package manifest contains only dependencies used by the launchpad', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.dependencies.ai, undefined);
  assert.equal(pkg.dependencies.swr, undefined);
  assert.equal(pkg.dependencies['lightweight-charts'], undefined);
  for (const retired of [
    'test:agent', 'test:market-scoring', 'test:vault-client',
    'test:charts', 'test:program-gates', 'test:webacy-security', 'test:swap-amount',
  ]) assert.equal(pkg.scripts[retired], undefined);
  assert.ok(pkg.dependencies['@meteora-ag/dynamic-bonding-curve-sdk']);
  assert.ok(pkg.dependencies['@solana/kit']);
});

test('Mainnet creator launch is enabled with exact live quotes and explicit wallet approvals', () => {
  const creator = read('components/LaunchpadCreateCoin.tsx');
  const token = read('components/LaunchpadTokenWarRoom.tsx');
  const rewards = read('components/LaunchpadRewards.tsx');
  const portfolio = read('components/LaunchpadPortfolio.tsx');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const quotes = read('lib/launchpad/transaction-cost-quote.ts');
  const config = read('src/config/launchpad.ts');
  assert.match(creator, /prepareWelpLaunchConfig/);
  assert.match(creator, /prepareWelpLaunchPool/);
  assert.match(creator, /LiveCostBreakdown/);
  assert.match(creator, /Prepare pool \+ first-buy live cost quote/);
  assert.match(creator, /initial buy amount/i);
  assert.match(creator, /This is market capital—not a platform fee or account rent/);
  assert.match(creator, /Preparing a quote does not move funds/);
  assert.match(creator, /fundingGapLamports > 0/);
  assert.match(creator, /No wallet request was opened/);
  assert.match(creator, /step="0\.000000001"/);
  assert.match(transactions, /client\.creator\.createPoolWithFirstBuy\(/);
  assert.match(transactions, /eligibleForFirstSwapWithMinFee/);
  assert.match(quotes, /getMinimumBalanceForRentExemption/);
  assert.match(quotes, /getFeeForMessage/);
  assert.match(quotes, /simulateTransaction/);
  assert.match(quotes, /preBalances/);
  assert.match(quotes, /postBalances/);
  assert.doesNotMatch(creator, /0\.008185|0\.015004|0\.033189/);
  assert.match(creator, /MAINNET_CREATOR_LAUNCHES_ENABLED/);
  assert.match(creator, /Launch a token/);
  assert.match(creator, /Launch token \+ first buy/);
  assert.match(transactions, /MAINNET_CREATOR_LAUNCHES_ENABLED/);
  assert.match(config, /MAINNET_CREATOR_LAUNCHES_ENABLED = true/);
  assert.match(token, /Mainnet DBC buys and sells use live quotes/);
  assert.match(token, /claimWelpPoolFee/);
  assert.doesNotMatch(token, /executeWelpSwap/);
  assert.match(token, /isMainnetDbcFeeClaimAllowed\(pool\.poolAddress, walletSession\.account\.address, pool\.baseMint, claimType\)/);
  assert.match(token, /isMainnetDbcFeeClaimAllowed\(pool\.poolAddress, connected\.account\.address, pool\.baseMint, 'creator'\)/);
  assert.match(token, /Only the original on-chain creator can claim this coin’s creator fees/);
  assert.match(rewards, /claimWelpPoolFee/);
  assert.match(rewards, /function canClaim/);
  assert.match(portfolio, /Mainnet DBC buys and sells are available only for verified, non-graduated pools/);
  assert.match(portfolio, /graduated pools remain unavailable until the separate DAMM v2 route is released/);
  assert.doesNotMatch(portfolio, /Selling unavailable in this release|disabled WELP order preview only/);
  assert.match(transactions, /ACTIVE_CLUSTER !== 'devnet'/);
  assert.match(transactions, /signAndSendMeteoraTransaction/);
  assert.match(config, /ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta'/);
  assert.match(config, /MAINNET_DBC_CONFIG = ''/);
  assert.match(config, /MAINNET_TITAN_DBC_CONFIG = ''/);
});

test('current production-readiness docs distinguish the finalized Blitz and Titan receipts', () => {
  const readiness = read('docs/PRODUCTION_READINESS.md');
  const releaseGates = read('docs/RELEASE_GATES.md');
  const security = read('docs/WEB3_SECURITY_AUDIT.md');
  const productAudit = read('docs/PRODUCT_AUDIT_FLYWHEEL_TRADE_BUDGET_2026-12-16.md');
  const costs = read('docs/WELP_TWO_TIER_CONFIG_AND_CREATOR_LAUNCH_COST_BREAKDOWN_2026-12-16.md');
  assert.match(readiness, /releaseSha: 8b84ddf7104fe092ceed08b26719147572de58c3/);
  assert.match(readiness, /verifiedConfigCount: 1/);
  assert.match(readiness, /Blitz is initialized, finalized and closed to repeat setup/);
  assert.match(readiness, /Titan is also initialized, finalized and closed to repeat setup/);
  assert.match(readiness, /Combined partner setup debit: 0\.0060764 SOL/);
  assert.match(readiness, /confirm_production_deploy=true/);
  assert.doesNotMatch(readiness, /Blitz and Titan both .*not_configured/);
  assert.match(security, /Historical follow-up status — 17 December 2026/);
  assert.match(readiness, /same-origin.*`POST \/api\/creator-launch\/rpc` endpoint/i);
  assert.match(readiness, /Historical creator-launch RPC blocker — PR #155 \(resolved 18 December 2026\)/);
  assert.match(readiness, /successful Trust Wallet Mainnet creator launch with its atomic first buy was subsequently confirmed/);
  assert.doesNotMatch(readiness, /Do not attempt a Mainnet creator launch from the current Production deployment/i);
  assert.match(readiness, /Mainnet DBC buys\/sells for verified non-graduated WELP pools/);
  assert.match(readiness, /eligible original-creator DBC fee claims/);
  assert.match(readiness, /general WELP partner claims remain restricted to the exact single-pool Admin pilot/);
  assert.match(readiness, /WELP-managed DAMM v2 migration submission, integrated DAMM v2 position-fee claims and graduated-pool DBC swaps remain gated/);
  assert.match(readiness, /explicitly configured server-side Helius Mainnet credential/);
  assert.match(readiness, /compiled transaction-wide signer\/writable-account sets/);
  assert.match(readiness, /fails closed with HTTP 503 rather than silently falling back to the public Mainnet RPC/);
  assert.match(readiness, /narrowly validated `sendTransaction` carrying a fully signed legacy transaction/i);
  assert.match(readiness, /\x60POST \/api\/creator-launch\/rpc\x60/);
  assert.match(readiness, /50042653844/);
  assert.match(readiness, /0\.007759872 SOL/);
  assert.match(releaseGates, /30\.983605565 SOL/);
  assert.match(readiness, /120 requests per source IP per 60 seconds/i);
  assert.match(readiness, /exact eight-instruction atomic SPL-token pool-initialization plus first-buy bundle/i);
  assert.match(readiness, /HTTP `getSignatureStatuses` polling and blockhash-expiry checks/);
  assert.match(readiness, /no duplicate element IDs, images missing an `alt` attribute, unlabeled visible form controls, unnamed buttons or empty links/);
  assert.match(readiness, /These are server-rendered HTML, API and served-CSS checks/);
  assert.match(security, /Blitz is initialized and finalized/);
  assert.match(security, /Titan is initialized and finalized/);
  assert.match(security, /Titan partner initialization: COMPLETE/);
  assert.doesNotMatch(security, /Broadcast signature rejection remains unresolved in Production/);
  assert.match(productAudit, /Runtime discovery scans DBC PoolConfigs scoped to the WELP partner fee-claimer/);
  assert.match(costs, /Public-market discovery is implemented as scoped dynamic verification/);
  assert.doesNotMatch(costs, /Before enabling Mainnet creator launch, engineers must prove that the public directory/);
});

test('initial buy amount accepts positive SOL decimals up to nine places', () => {
  for (const amount of ['0.000123', '0.000000001', '1', '12.345678901']) {
    assert.equal(isValidFirstBuyAmount(amount), true, amount);
  }
  for (const amount of ['0', '0.0', '-0.01', '1.1234567890', '1e-3', 'NaN', '', '.01', '1.']) {
    assert.equal(isValidFirstBuyAmount(amount), false, amount);
  }
});

test('creator launch form restores local drafts without reusing expired transaction quotes', () => {
  const creator = read('components/LaunchpadCreateCoin.tsx');
  assert.match(creator, /welpup:creator-launch-draft:v2/);
  assert.match(creator, /window\.localStorage\.getItem\(creatorLaunchDraftStorageKey\(connectedAddress\)\)/);
  assert.match(creator, /window\.localStorage\.setItem\(draftStorageKey, JSON\.stringify\(draft\)\)/);
  assert.match(creator, /setPinned\(validPinned\)/);
  assert.match(creator, /Live quotes must be prepared again before approval/);
  assert.match(creator, /window\.localStorage\.removeItem\(creatorLaunchDraftStorageKey\(connectedAddress\)\)/);
  assert.match(creator, /parsed\.walletAddress === connectedAddress/);
  assert.match(creator, /parsed\.cluster === ACTIVE_CLUSTER/);
  assert.match(creator, /draftReady/);
  assert.match(creator, /will not be shown when a different wallet is connected/);
  const draftType = creator.match(/type CreatorLaunchFormDraft = \{([\s\S]*?)\n\};/)?.[1] ?? '';
  assert.match(draftType, /version: 2/);
  assert.match(draftType, /walletAddress: string/);
  assert.match(draftType, /cluster: 'devnet' \| 'mainnet-beta'/);
  assert.match(draftType, /pinned: UploadResult \| null/);
  assert.doesNotMatch(draftType, /poolDraft|configDraft|firstBuyPreview|secretKey|privateKey|seedPhrase/i);
});

test('Vercel release runbook records the current Production gap and validates SEO metadata', () => {
  const runbook = read('docs/VERCEL_DEPLOYMENT_RUNBOOK.md');
  assert.match(runbook, /Latest source-versus-Production audit — 26 December 2026/);
  assert.match(runbook, /898e1f9eb400c47fb3e75e6d08bf2ea6de8d169a/);
  assert.match(runbook, /Latest application-code baseline:[\s\S]*?1990e797f6071d8802a9740a66e9a65ac165d9bc/);
  assert.match(runbook, /Audit-only updates after the application-code baseline:[\s\S]*PR #211[\s\S]*PR #212[\s\S]*PR #213/);
  assert.match(runbook, /latest checked main-branch CI after PR #213.*51996716929/);
  assert.doesNotMatch(runbook, /commits ahead/);
  assert.match(runbook, /public sitemap, marks connected-wallet Portfolio and Creator Fees routes no-index/);
  assert.match(runbook, /current live sitemap still lists `\/portfolio` and omits `\/pool-stages`/);
  assert.match(runbook, /`\/sitemap.xml` includes `\/pool-stages` and excludes no-index connected-wallet\/admin and dynamic token routes/);
  assert.match(runbook, /route-specific Open Graph\/Twitter URL, title and description/);
  assert.match(runbook, /protected manual release is completed/);
  assert.match(runbook, /GitHub `main` branch endpoint currently reports `protected: false`/);
  assert.match(runbook, /CODEOWNERS alone does not require reviews/);
});
