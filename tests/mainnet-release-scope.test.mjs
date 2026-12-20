import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Mainnet creator launches and verified-pool swaps are separated from gated claims and migration', () => {
  const config = read('src/config/launchpad.ts');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const status = read('app/api/status/route.ts');
  const compatibilityStatus = read('app/api/meteora-dbc/status/route.ts');
  const systemStatus = read('components/LaunchpadSystemStatus.tsx');
  const whitepaper = read('app/whitepaper/page.tsx');
  const discovery = read('components/LaunchpadDiscoveryTerminal.tsx');

  assert.match(config, /ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta'/);
  assert.match(config, /MAINNET_CREATOR_LAUNCHES_ENABLED = true/);
  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_ENABLED = false/);
  assert.match(transactions, /MAINNET_CREATOR_LAUNCHES_ENABLED/);
  assert.match(transactions, /function assertDevnetWallet[\s\S]*ACTIVE_CLUSTER !== 'devnet'/);
  const feeClaim = transactions.slice(transactions.indexOf('export async function claimWelpPoolFee'));
  assert.match(feeClaim, /ACTIVE_CLUSTER === 'mainnet-beta'/);
  assert.ok(feeClaim.indexOf('MAINNET_DBC_FEE_CLAIMS_ENABLED') < feeClaim.indexOf('assertDevnetWallet(session)'));
  assert.match(feeClaim, /const payer = assertDevnetWallet\(session\)/);
  assert.ok(feeClaim.indexOf('assertDevnetWallet(session)') < feeClaim.indexOf('new DynamicBondingCurveClient'));
  assert.match(feeClaim, /Only the partner fee-claimer wallet configured in this PoolConfig/);
  assert.match(feeClaim, /Only the creator wallet recorded in this DBC pool/);
  assert.match(feeClaim, /if \(pool\.poolState\.isMigrated === 1\)/);
  assert.match(feeClaim, /if \(!amount \|\| amount\.isZero\(\)\)/);
  assert.match(transactions, /confirmation could not be established/);
  assert.match(transactions, /Do not retry; inspect this signature first/);
  assert.match(transactions, /Creator PoolConfig transaction was confirmed with signature/);
  assert.match(transactions, /Creator pool transaction was confirmed with signature/);
  assert.match(status, /creatorLaunchesEnabled: isMainnet && MAINNET_CREATOR_LAUNCHES_ENABLED/);
  assert.ok(status.indexOf('process.env.NEXT_PUBLIC_WELP_RELEASE_SHA') < status.indexOf('process.env.VERCEL_GIT_COMMIT_SHA'), 'the protected CLI deployment SHA must take precedence over stale Git deployment context');
  assert.match(status, /Cache-Control.*private, no-store/);
  assert.match(status, /creatorLaunchesEndToEndVerified: false/);
  assert.match(status, /tradingEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED && MAINNET_DBC_SELLS_ENABLED/);
  assert.match(status, /mainnetDbcBuysEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED/);
  assert.match(status, /Creator launch enabled · first Mainnet launch receipt recorded; broader device checks pending/);
  assert.match(status, /mainnetConfigInitializationEnabled: false/);
  assert.match(status, /mainnetPartnerConfigsImmutable/);
  assert.match(status, /Mainnet DBC buys and sells are enabled for verified, non-graduated pools/);
  assert.match(status, /mainnetDbcSellsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_SELLS_ENABLED/);
  assert.match(status, /mainnetDbcFeeClaimsEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(status, /mainnetDbcCreatorFeeClaimsEnabled: isMainnet && MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED/);
  assert.match(status, /mainnetDbcFeeClaimsPilotEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED/);
  assert.match(status, /mainnetMigrationEnabled: false/);
  assert.match(status, /creatorLaunchFirstMainnetReceiptRecorded: isMainnet/);
  assert.match(compatibilityStatus, /creatorLaunchesEnabled:/);
  assert.match(compatibilityStatus, /tradingTransactionsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_BUYS_ENABLED && MAINNET_DBC_SELLS_ENABLED/);
  assert.match(compatibilityStatus, /feeClaimsEnabled: false/);
  assert.match(compatibilityStatus, /dammV2MigrationEnabled: false/);
  assert.match(systemStatus, /First Mainnet launch receipt recorded · broader wallet\/device checks pending/);
  assert.match(systemStatus, /Original creators can claim eligible DBC trading fees only for verified, non-graduated WELP pools/);
  assert.match(discovery, /Mainnet buys and sells work for verified, non-graduated DBC pools/);
  assert.match(discovery, /Original creators can claim eligible DBC fees for verified non-graduated WELP pools/);
  assert.match(whitepaper, /Creator launches are enabled; DBC buys and sells are enabled/);
  assert.match(whitepaper, /The creator flow can prepare and submit creator-owned Mainnet PoolConfigs and an atomic DBC pool-plus-first-buy transaction/);
  assert.match(whitepaper, /first real-device launch must be confirmed on-chain/);
});

test('security scanner remains pinned to an immutable action commit', () => {
  const workflow = read('.github/workflows/ci.yml');
  assert.match(workflow, /trufflesecurity\/trufflehog@[0-9a-f]{40}/);
  assert.doesNotMatch(workflow, /trufflesecurity\/trufflehog@main/);
});

test('Production deployment is manual-only to protect the Vercel daily allowance', () => {
  const workflow = read('.github/workflows/sync-vercel-production-secrets.yml');
  const trigger = workflow.match(/^on:\r?\n([\s\S]*?)^jobs:/m)?.[1] ?? '';
  assert.match(trigger, /workflow_dispatch:/);
  assert.match(workflow, /confirm_production_deploy/);
  assert.match(workflow, /CONFIRM_PRODUCTION_DEPLOY/);
  assert.doesNotMatch(trigger, /push:/);
  assert.match(workflow, /expect\(status\.creatorLaunchesEnabled === true/);
  assert.match(workflow, /expect\(status\.creatorLaunchesEndToEndVerified === false/);
  assert.match(workflow, /expect\(status\.tradingEnabled === true/);
  assert.match(workflow, /expect\(status\.mainnetDbcSellsEnabled === true/);
  assert.match(workflow, /Creator launch enabled · first Mainnet launch receipt recorded; broader device checks pending/);
  assert.match(workflow, /expect\(status\.mainnetPartnerConfigsImmutable === true/);
  assert.match(workflow, /expect\(status\.sharedPartnerConfigCount === 2/);
  assert.match(workflow, /attempt <= 15/);
  assert.match(workflow, /candidate\?\.releaseSha === expectedSha/);
  assert.match(workflow, /pools\.state === 'operational'/);
  assert.match(workflow, /pools\.scanErrors.*length === 0/);
  const securityAudit = read('docs/WEB3_SECURITY_AUDIT.md');
  assert.match(securityAudit, /A push webhook is not required for this read path/);
  assert.match(securityAudit, /No Helius webhook should be created for WELP-UP/);
});

test('creator outreach and CLI help reflect the current Mainnet launch boundary', () => {
  const outreach = read('docs/CREATOR_OUTREACH_PLAYBOOK.md');
  const referral = read('docs/REFERRAL_PARTNER_PROGRAM.md');
  const cli = read('scripts/mainnet-config.ts');
  const whitepaper = read('WHITEPAPER.md');
  assert.match(outreach, /ending-fee cap.*1% to 5%/);
  assert.doesNotMatch(outreach, /1%[–-]15%|1\.\.15/);
  assert.match(outreach, /Creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled in code/);
  assert.match(outreach, /first successful real-device end-to-end Mainnet creator launch has not yet been recorded/);
  assert.doesNotMatch(outreach, /public Mainnet launches are not enabled yet|public Mainnet token-launch workflow is not enabled yet/);
  assert.match(referral, /first successful real-device Mainnet end-to-end launch is not yet recorded/);
  assert.doesNotMatch(referral, /public Mainnet token creation, swaps and fee claims are disabled/);
  assert.match(cli, /anti-sniper-ending-fee 1\.\.5/);
  assert.match(whitepaper, /read-only receipt and expense record/);
  assert.doesNotMatch(whitepaper, /separately initializes partner-owned Blitz/);
});

test('Mainnet docs distinguish code enablement from successful real-device verification', () => {
  const integration = read('docs/METEORA_DBC_INTEGRATION.md');
  const terminal = read('docs/MAINNET_CONFIG_TERMINAL.md');
  const readiness = read('docs/PRODUCTION_READINESS.md');
  const founder = read('docs/FOUNDING_CREATOR_PROGRAM.md');
  const productAudit = read('docs/PRODUCT_AUDIT_FLYWHEEL_TRADE_BUDGET_2026-12-16.md');
  assert.match(integration, /Creator-owned Mainnet PoolConfig setup and atomic DBC pool-plus-first-buy launches are enabled in the code path/);
  assert.match(integration, /has not yet passed a successful real-device Mainnet end-to-end test/);
  assert.match(terminal, /enabled for Mainnet signing and broadcast in source/);
  assert.match(terminal, /has not yet passed a successful real-device Mainnet launch test/);
  assert.match(readiness, /daily Production deployment allowance/);
  assert.match(readiness, /manual-only/);
  assert.match(founder, /ending-fee cap is 1%–5%/);
  assert.doesNotMatch(founder, /1%–15%/);
  assert.match(productAudit, /follow-up status \(17 December 2026\)/i);
  assert.match(productAudit, /Production workflow #30 published source SHA/);
});
