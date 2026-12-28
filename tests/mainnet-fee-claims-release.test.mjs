import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  Keypair,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from '@solana/web3.js';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Mainnet DBC creator, platform and partner fee claims remain independently role-gated', () => {
  const config = read('src/config/launchpad.ts');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const rewards = read('components/LaunchpadRewards.tsx');
  const warRoom = read('components/LaunchpadTokenWarRoom.tsx');
  const apiStatus = read('app/api/status/route.ts');
  const dbcStatus = read('app/api/meteora-dbc/status/route.ts');
  const productionDeploy = read('.github/workflows/sync-vercel-production-secrets.yml');

  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_ENABLED = true/);
  assert.match(config, /MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED = true/);
  assert.match(config, /claimType === 'partner_creation'[\s\S]*?MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED/);
  assert.match(config, /MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED = true/);
  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED = false/);
  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_PILOT_POOL = 'Hd1Svypn4tzvU5QFhKiGmjWNWn9VUEsMZjZ5P9mxKpaQ'/);
  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_PILOT_MINT = 'HRbYTAP3ErbZ4fCjoafYS3bEUeyeiU31Jm82xmxeMARj'/);
  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_PILOT_WALLET = PARTNER_FEE_CLAIMER/);
  assert.match(config, /export function isMainnetDbcFeeClaimAllowed/);
  assert.match(transactions, /export async function prepareWelpMainnetFeeClaim/);
  assert.match(transactions, /export async function submitWelpMainnetFeeClaim/);
  assert.match(transactions, /operation: input\.claimType === 'creator' \? 'fee_claim' : 'fee_claim_partner'/);
  assert.match(transactions, /feeClaimType: input\.claimType/);
  assert.match(transactions, /internal\.feeClaimType === 'creator'/);
  assert.match(transactions, /feeClaimPoolAddress: poolAddress\.toBase58\(\)/);
  assert.match(transactions, /isMainnetDbcFeeClaimAllowed\(input\.poolAddress, payer\.toBase58\(\), undefined, input\.claimType\)/);
  assert.match(transactions, /getMeteoraWalletSignOnlyCapability/);
  assert.match(transactions, /non-broadcast signTransaction support/);
  assert.match(transactions, /internal\.operation === 'fee_claim_partner'/);
  assert.match(transactions, /isMainnetDbcFeeClaimAllowed\(internal\.poolAddress, session\.account\.address, internal\.baseMintAddress, internal\.claimType\)/);
  assert.match(transactions, /feeClaimMintAddress: pool\.poolState\.baseMint\.toBase58\(\)/);
  assert.match(transactions, /No wallet request was opened and nothing was signed or sent/);
  assert.match(transactions, /assertSameMessage\(expectedMessage, landed\.transaction\.message\.serialize\(\)\)/);

  const devnetClaimIndex = transactions.indexOf('export async function claimWelpPoolFee');
  const mainnetGuardIndex = transactions.indexOf("if (ACTIVE_CLUSTER === 'mainnet-beta')", devnetClaimIndex);
  const devnetWalletIndex = transactions.indexOf('const payer = assertDevnetWallet(session);', devnetClaimIndex);
  assert.ok(devnetClaimIndex >= 0 && mainnetGuardIndex > devnetClaimIndex && devnetWalletIndex > mainnetGuardIndex,
    'The legacy Devnet claim helper must reject Mainnet before reaching its Devnet-only builder');

  assert.match(rewards, /MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED/);
  assert.match(rewards, /isMainnetDbcFeeClaimAllowed\(pool\.poolAddress, walletAddress, pool\.baseMint, type\)/);
  assert.match(rewards, /original on-chain creator/);
  assert.match(rewards, /configured WELP partner trading-fee balance/);
  assert.match(rewards, /forceFresh \? '\/api\/pools\?fresh=1'/);
  assert.match(rewards, /setFeedFresh\(false\)/);
  assert.match(rewards, /ESTIMATED CREATOR FEES CLAIMED/);
  assert.match(rewards, /Estimated WELP partner trading fees claimed/);
  assert.match(rewards, /claim event and the wallet/);
  assert.match(rewards, /WELP platform fee ledger/);
  assert.match(rewards, /Top creators · all-time fees earned/);
  assert.match(rewards, /platform wallet transaction history/);
  assert.match(rewards, /feed\.pagination\?\.complete === true/);
  assert.match(rewards, /!pool\.partnerPoolCreationFeeClaimed/);
  assert.match(rewards, /explorer\.solana\.com\/address/);
  assert.match(rewards, /Review fee claim before wallet approval/);
  assert.match(rewards, /Destination wallet:/);
  assert.match(rewards, /Simulation source slot:/);
  assert.match(rewards, /Network fee:/);
  assert.match(rewards, /Funding gap:/);
  assert.match(warRoom, /prepareWelpMainnetFeeClaim/);
  assert.match(warRoom, /submitWelpMainnetFeeClaim/);
  assert.match(warRoom, /isMainnetDbcFeeClaimAllowed\(pool\.poolAddress, connected\.account\.address, pool\.baseMint, 'creator'\)/);
  assert.match(warRoom, /Creator claims are enabled for every verified WELP coin/);
  assert.match(warRoom, /Review Mainnet fee claim/);
  assert.match(warRoom, /Destination wallet:/);
  assert.match(apiStatus, /mainnetDbcFeeClaimsEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(apiStatus, /mainnetDbcCreatorFeeClaimsEnabled: isMainnet && MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED/);
  assert.match(apiStatus, /mainnetDbcFeeClaimsPilotEnabled: isMainnet && MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED/);
  assert.match(apiStatus, /mainnetDbcPartnerCreationFeeClaimsEnabled: isMainnet && MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED/);
  assert.match(dbcStatus, /feeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(dbcStatus, /anyFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && \(MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED \|\| MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED \|\| MAINNET_DBC_FEE_CLAIMS_ENABLED \|\| MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED\)/);
  assert.match(dbcStatus, /partnerFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(dbcStatus, /mainnetDbcFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_ENABLED/);
  assert.match(dbcStatus, /mainnetDbcCreatorFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED/);
  assert.match(dbcStatus, /mainnetDbcFeeClaimsPilotEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_FEE_CLAIMS_PILOT_ENABLED/);
  assert.match(dbcStatus, /mainnetDbcPartnerCreationFeeClaimsEnabled: ACTIVE_CLUSTER === 'mainnet-beta' && MAINNET_DBC_PARTNER_CREATION_FEE_CLAIMS_ENABLED/);
  assert.match(productionDeploy, /status\.mainnetDbcFeeClaimsEnabled === true/);
  assert.match(productionDeploy, /General Mainnet partner DBC trading-fee claims must be enabled/);
  assert.match(productionDeploy, /mainnetDbcCreatorFeeClaimsEnabled === true/);
  assert.match(productionDeploy, /mainnetDbcFeeClaimsPilotEnabled === false/);
  assert.match(productionDeploy, /mainnetDbcPartnerCreationFeeClaimsEnabled === true/);
});

test('Dedicated Mainnet fee-claim RPC admits only exact wallet-signed SDK claim instructions', () => {
  const route = read('app/api/mainnet-fee-claims/rpc/route.ts');
  const policy = read('lib/server/mainnet-dbc-fee-claim-policy.ts');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const config = read('src/config/launchpad.ts');
  const wallet = read('lib/meteora-wallet.ts');

  for (const required of [
    'isSameOrigin(request)',
    'isHeliusCredentialConfigured()',
    'MAX_REQUEST_BODY_BYTES',
    'MAX_REQUESTS_PER_WINDOW',
    'isMainnetDbcFeeClaimAllowed',
    'inspectMainnetDbcFeeClaimTransaction',
    'verifySignatures(true)',
    'getMeteoraWalletSignOnlyCapability',
    'getPoolFeeMetrics',
    'parsed.maxQuoteAmount > currentAmount',
    'client.partner.claimPartnerTradingFee',
    'client.creator.claimCreatorTradingFee',
    'client.partner.claimPartnerPoolCreationFee',
    'exactCompiledMessage(actualForComparison, expectedForComparison)',
    'pool.poolState.isMigrated === 1',
    'config.feeClaimer.equals(parsed.payer)',
    'pool.poolState.creator.equals(parsed.payer)',
    'config.leftoverReceiver.toBase58()',
    'CollectFeeMode.QuoteToken',
    'pagination?.complete !== true',
  ]) {
    assert.ok(route.includes(required) || policy.includes(required) || transactions.includes(required),
      'missing required Mainnet claim control: ' + required);
  }

  assert.match(policy, /isMainnetDbcFeeClaimAllowed\(parsed\.pool\.toBase58\(\), parsed\.payer\.toBase58\(\), row\.baseMint, parsed\.claimType\)/);
  assert.match(policy, /Creator claims are enabled only for verified WELP pools/);
  assert.match(config, /MAINNET_DBC_FEE_CLAIMS_PILOT_MINT/);
  assert.match(config, /claimType === 'creator'/);
  assert.match(config, /MAINNET_DBC_CREATOR_FEE_CLAIMS_ENABLED/);
  assert.match(transactions, /Connect the original creator wallet recorded on this DBC pool/);
  assert.match(wallet, /export function getMeteoraWalletSignOnlyCapability/);
  assert.match(wallet, /Trust's own Wallet Standard adapter exposes both methods/);
  assert.match(policy, /The wallet transaction differs from the exact SDK-built WELP fee-claim message/);
  assert.match(policy, /Only the original on-chain pool creator can claim creator trading fees/);
  assert.match(policy, /Only the recorded WELP partner fee-claimer can claim partner trading fees/);
  assert.match(route, /validateAndNormalizeMainnetFeeClaimRpcRequest/);
  assert.ok(route.includes('inspectMainnetDbcFeeClaimTransaction(body.method, rpcParams)'));
  assert.ok(route.includes('launchpadRpc<unknown>(body.method, rpcParams, 20_000)'));
  assert.match(policy, /DBC trading-fee claims are unavailable after migration/);
  assert.doesNotMatch(policy, /sendRawTransaction|sendTransaction\s*\(|sendAndConfirmTransaction|Keypair|PRIVATE_KEY|SECRET_KEY/);
});

test('Mainnet creator claims require complete dynamic PoolConfig discovery before the feed can be trusted', () => {
  const configs = read('lib/server/launchpad-config.ts');
  const pools = read('app/api/pools/route.ts');
  const policy = read('lib/server/mainnet-dbc-fee-claim-policy.ts');

  assert.match(configs, /export type LaunchpadConfigDiscovery/);
  assert.match(configs, /discoveryComplete: boolean/);
  assert.match(configs, /Complete Mainnet PoolConfig discovery requires the configured Helius credential/);
  assert.match(configs, /Mainnet PoolConfig discovery failed or returned incomplete pagination/);
  assert.match(configs, /dynamic\.some\(\(snapshot\) => !snapshot\.ok\)/);
  assert.match(pools, /ACTIVE_CLUSTER === 'mainnet-beta' && !snapshots\.discoveryComplete/);
  assert.match(pools, /configDiscoveryComplete: false/);
  assert.match(pools, /configDiscoveryComplete: snapshots\.discoveryComplete === true/);
  assert.match(policy, /pagination\?\.complete !== true/);
  assert.match(policy, /pagination\.configDiscoveryComplete !== true/);
  assert.match(pools, /partnerPoolCreationFeeClaimed: \(pool\.creationFeeBits & 0b10\) !== 0/);
  assert.match(pools, /protocolPoolCreationFeeClaimed: \(pool\.creationFeeBits & 0b01\) !== 0/);
});

test('Mainnet fee-claim readiness checker verifies authority and simulates only', () => {
  const checker = read('scripts/mainnet-fee-claims-check.ts');

  for (const required of [
    'This checker remains read-only even when claim features are enabled.',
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
  assert.doesNotMatch(checker, /sendRawTransaction|sendTransaction\\s*\\(|sendAndConfirmTransaction|\\.sign\\s*\\(/);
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
  assert.match(doc, /Read-only claim readiness check/);
  assert.match(doc, /Claims submitted during this release verification: none/i);
  assert.match(doc, /MAINNET_DBC_FEE_CLAIMS_ENABLED.*true/);
  assert.match(doc, /WELP platform pool-creation fee/);
  assert.match(doc, /graduation/i);
  assert.match(doc, /DAMM v2/i);
  assert.match(doc, /dedicated Mainnet fee-claim RPC policy/i);
});


test('Mainnet claim verifier permits only the canonical idempotent receiver ATA when that ATA is already verified on-chain', () => {
  const policy = read('lib/server/mainnet-dbc-fee-claim-policy.ts');
  assert.match(policy, /createAssociatedTokenAccountIdempotentInstruction/);
  assert.match(policy, /getAssociatedTokenAddressSync/);
  assert.match(policy, /getAccount\(connection, feeReceiverAta, 'confirmed', TOKEN_PROGRAM_ID\)/);
  assert.match(policy, /tokenAccount\.mint\.equals\(baseMint\)[\s\S]*tokenAccount\.owner\.equals\(parsed\.payer\)/);
  assert.match(policy, /optionalExistingAtaCreate/);
  assert.match(policy, /function sameInstructionIdentity/);
  assert.match(policy, /function exactCompiledMessage/);
  assert.match(policy, /\.compileMessage\(\)\.serialize\(\)/);
  assert.match(policy, /function transactionWithInstructions/);
  assert.match(policy, /sameInstructionIdentity\(instruction, optionalExistingAtaCreate!\)/);
  assert.match(policy, /actualAtaIndexes\.some\(\(index\) => index !== 1\)/);
  assert.match(policy, /exactCompiledMessage\(actualForComparison, expectedForComparison\)/);
  assert.doesNotMatch(policy, /meta\.isSigner === expected\.keys\[index\]\.isSigner/);
  assert.match(policy, /instructionMismatchSummary/);
});

test('Rewards claim actions render in a full-width section beneath pool metrics', () => {
  const rewards = read('components/LaunchpadRewards.tsx');
  const css = read('components/launchpad-rewards.css');
  const overrideStart = css.indexOf('Rewards claim actions: full-width panel below pool metrics');
  assert.ok(overrideStart >= 0, 'the dedicated Rewards claim-action layout overrides must be present');
  const layout = css.slice(overrideStart);
  const metricsIndex = rewards.indexOf('className="wl-reward-pool-metrics"');
  const actionsIndex = rewards.indexOf('className="wl-reward-pool-action-area"');
  assert.ok(metricsIndex >= 0 && actionsIndex > metricsIndex, 'claim actions must render after pool and accrued-fee metrics');
  assert.match(rewards, /className="wl-reward-pool-actions-heading"/);
  assert.match(rewards, /AVAILABLE CLAIM ACTIONS/);
  assert.match(rewards, /Claim creator trading fees/);
  assert.match(rewards, /Claim WELP partner trading fees/);
  assert.match(rewards, /Claim WELP pool-creation fee/);
  assert.match(rewards, /className="wl-reward-pool-creation-fee"/);
  assert.match(rewards, /POOL-CREATION FEE \(CONFIGURED\)/);
  assert.match(rewards, /WELP PARTNER SHARE \(90%\)/);
  assert.match(rewards, /Claim status: not yet claimed on-chain/);
  assert.match(rewards, /Claim status: already claimed on-chain/);
  assert.match(rewards, /!pool\.partnerPoolCreationFeeClaimed/);
  assert.match(rewards, /not an accrued trading-fee balance or automatic wallet payment/);
  assert.match(rewards, /Configured WELP partner share basis \(not yet received\)/);
  assert.match(rewards, /View token details/);
  assert.ok(layout.includes('grid-template-columns: minmax(0, 1fr);'));
  assert.ok(layout.includes('repeat(auto-fit, minmax(min(100%, 260px), 1fr))'));
  assert.ok(layout.includes('width: 100%;'));
  assert.ok(css.includes('.wl-reward-pool-creation-fee'));
  assert.ok(css.includes('grid-template-columns: repeat(2, minmax(0, 1fr));'));
  assert.ok(layout.includes('min-height: 48px;'));
  assert.ok(layout.includes('white-space: normal;'));
  assert.ok(layout.includes('@media (max-width: 880px)'));
  assert.ok(layout.includes('@media (max-width: 560px)'));
  assert.doesNotMatch(layout, /grid-template-columns:[^;]*25px/);
});


test('compiled Solana messages remain exact when Transaction.from expands account privileges across instructions', () => {
  const payer = Keypair.generate().publicKey;
  const sharedAccount = Keypair.generate().publicKey;
  const blockhash = Keypair.generate().publicKey.toBase58();
  const sdkTransaction = new Transaction();
  sdkTransaction.feePayer = payer;
  sdkTransaction.recentBlockhash = blockhash;
  sdkTransaction.add(
    new TransactionInstruction({
      programId: SystemProgram.programId,
      keys: [{ pubkey: sharedAccount, isSigner: false, isWritable: false }],
      data: Buffer.from([1]),
    }),
    new TransactionInstruction({
      programId: SystemProgram.programId,
      keys: [{ pubkey: sharedAccount, isSigner: true, isWritable: true }],
      data: Buffer.from([2]),
    }),
  );

  const walletWireBytes = sdkTransaction.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  const walletTransaction = Transaction.from(walletWireBytes);

  // SDK instruction metas are local. Transaction.from() reconstructs each
  // instruction from the message-global signer/writable privileges.
  assert.equal(sdkTransaction.instructions[0].keys[0].isSigner, false);
  assert.equal(sdkTransaction.instructions[0].keys[0].isWritable, false);
  assert.equal(walletTransaction.instructions[0].keys[0].isSigner, true);
  assert.equal(walletTransaction.instructions[0].keys[0].isWritable, true);
  assert.deepEqual(
    [...sdkTransaction.compileMessage().serialize()],
    [...walletTransaction.compileMessage().serialize()],
  );
});

test('claim receipt verifier requires one exact event and the decoded event amount', () => {
  const decoder = read('lib/launchpad/meteora-dbc-claim-events.ts');
  const transactions = read('lib/launchpad/browser-transactions.ts');
  const tests = read('tests/meteora-dbc-claim-events.test.mjs');
  assert.match(decoder, /EVENT_CPI_TAG/);
  assert.match(decoder, /CLAIM_EVENT_DISCRIMINATORS/);
  assert.match(decoder, /decodeMeteoraDbcClaimEventInstructionData/);
  assert.match(transactions, /assertMeteoraDbcClaimEventReceipt/);
  assert.match(transactions, /matching\.length !== 1/);
  assert.match(transactions, /event\.tokenQuoteAmountRaw !== params\.receivedAmountRaw/);
  assert.match(transactions, /event\.feeReceiver !== params\.payer\.toBase58\(\)/);
  assert.match(tests, /decodes the creator trading-fee claim event/);
  assert.match(tests, /rejects invalid, wrong-program-format and truncated claim event data/);
});

test('fee ledger hides stale amounts and all claim actions until an uncached complete feed is read', () => {
  const rewards = read('components/LaunchpadRewards.tsx');
  const pools = read('app/api/pools/route.ts');
  assert.match(rewards, /fetch\(forceFresh \? '\/api\/pools\?fresh=1'/);
  assert.match(rewards, /cache: forceFresh \? 'no-store' : 'default'/);
  assert.match(rewards, /const feedComplete = feedFresh/);
  assert.match(rewards, /if \(!feedComplete \|\| !walletAddress\) return false/);
  assert.match(rewards, /await refresh\(true\)/);
  assert.match(pools, /searchParams\.get\('fresh'\) === '1'/);
  assert.match(pools, /forceFresh[\s\S]*?Cache-Control.*no-store/);
});
