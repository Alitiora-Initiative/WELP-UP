import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Mainnet DBC fee-claim release flag is enabled', () => {
  const config = read('src/config/launchpad.ts');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const rewards = read('components/LaunchpadRewards.tsx');
  const apiStatus = read('app/api/status/route.ts');
  const dbcStatus = read('app/api/meteora-dbc/status/route.ts');
  const productionDeploy = read('.github/workflows/sync-vercel-production-secrets.yml');

  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_ENABLED = true/);

  const claimIndex = transactions.indexOf('export async function claimWelpPoolFee');
  const mainnetGuardIndex = transactions.indexOf("ACTIVE_CLUSTER === 'mainnet-beta'", claimIndex);
  const devnetWalletIndex = transactions.indexOf('const payer = assertClaimPayer(session);', claimIndex);
  assert.ok(claimIndex >= 0 && mainnetGuardIndex > claimIndex && devnetWalletIndex > mainnetGuardIndex,
    'Mainnet fee claim flag is checked before the payer is asserted');
  assert.match(transactions.slice(mainnetGuardIndex, devnetWalletIndex), /MAINNET_DBC_FEE_CLAIMS_ENABLED/);

  assert.match(rewards, /MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(rewards, /Mainnet DBC fee claims are enabled for verified/);
  assert.match(apiStatus, /mainnetDbcFeeClaimsEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(dbcStatus, /mainnetDbcFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(productionDeploy, /status\.mainnetDbcFeeClaimsEnabled === true/);
  assert.match(productionDeploy, /Mainnet DBC fee claims are enabled for verified non-graduated pools/);
});

test('Mainnet fee-claim readiness checker verifies authority and simulates only', () => {
  const checker = read('scripts/mainnet-fee-claims-check.ts');

  for (const required of [
    'MAINNET_DBC_FEE_CLAIMS_ENABLED === true',
    'getGenesisHash()',
    'fetchVerifiedPoolFeed()',
    'pagination?.complete !== true',
    'getPool(poolAddress)',
    'getPoolConfig(configAddress)',
    'getPoolFeeMetrics',
    "const CLAIM_WSOL_SEED = 'dbc-claim-wsol'",
    'PublicKey.createWithSeed(params.feeClaimer, CLAIM_WSOL_SEED, TOKEN_PROGRAM_ID)',
    "label: 'Verified SOL fee-claim proceeds'",
    'expectedCreditLamports: Number(BigInt(params.amountRaw))',
    'config.feeClaimer.equals(PARTNER_CLAIMER)',
    'config.leftoverReceiver.toBase58()',
    'quoteSolanaTransactionCosts',
    'client.partner.claimPartnerTradingFee',
    'client.creator.claimCreatorTradingFee',
    'client.partner.claimPartnerPoolCreationFee',
    "claimsSubmitted: false",
    'signed: false',
    'simulation_blocked',
    'skipped_migrated',
  ]) assert.ok(checker.includes(required), 'missing required safety/control: ' + required);

  assert.doesNotMatch(checker, /sendRawTransaction|sendTransaction\s*\(|sendAndConfirmTransaction|\.sign\s*\(|Keypair|PRIVATE_KEY|SECRET_KEY/);
  assert.match(checker, /The configured RPC endpoint did not identify Solana Mainnet/);
  assert.match(checker, /const MAINNET_GENESIS_HASH = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'/);
  assert.match(checker, /Both shared WELP Mainnet partner PoolConfigs must be present and verified/);
});

test('manual Mainnet fee-claim workflow uses no signing key and never deploys', () => {
  const workflow = read('.github/workflows/mainnet-fee-claims-check.yml');
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /HELIUS_API_KEY:\s*\$\{\{\s*secrets\.HELIUS_API_KEY\s*\}\}/);
  assert.match(workflow, /npm run launchpad:mainnet:claims-check/);
  assert.match(workflow, /contents:\s*read/);
  assert.doesNotMatch(workflow, /DEVNET_TEST_KEYPAIR|PRIVATE_KEY|VERCEL_TOKEN|vercel deploy|sendRawTransaction|sendTransaction/);
});

test('fee-claim release document keeps DBC claims separate from DAMM v2 LP fees', () => {
  const doc = read('docs/MAINNET_FEE_CLAIMS_RELEASE.md');
  assert.match(doc, /Read-only readiness check/);
  assert.match(doc, /Claims submitted: no/i);
  assert.match(doc, /MAINNET_DBC_FEE_CLAIMS_ENABLED.*true/);
  assert.match(doc, /Pool-creation fee claims/);
  assert.match(doc, /graduation/i);
  assert.match(doc, /DAMM v2/i);
  assert.match(doc, /dedicated Mainnet fee-claim RPC policy/i);
});
