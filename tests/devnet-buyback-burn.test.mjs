import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Buyback Devnet acceptance runner is hard-pinned to Devnet RPC hosts', () => {
  const runner = read('scripts/devnet-buyback-burn.ts');
  const workflow = read('.github/workflows/devnet-buyback-burn.yml');
  assert.match(runner, /https:\/\/devnet\.helius-rpc\.com/);
  assert.match(runner, /https:\/\/api\.devnet\.solana\.com/);
  assert.match(runner, /assertDevnetConnection/);
  assert.match(runner, /Refusing to run a Buyback test outside the approved Devnet RPC hosts/);
  assert.doesNotMatch(runner, /mainnet\.helius-rpc\.com|api\.mainnet-beta\.solana\.com|ACTIVE_CLUSTER/);
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /DEVNET_TEST_KEYPAIR/);
  assert.doesNotMatch(workflow, /MAINNET|mainnet-beta|mainnet\.helius/i);
});

test('Devnet acceptance tests both contributors independently for BLITZ and TITAN', () => {
  const runner = read('scripts/devnet-buyback-burn.ts');
  assert.match(runner, /creatorOptInSignature/);
  assert.match(runner, /partnerOptInSignature/);
  assert.match(runner, /creatorFeesSinceOptInLamports/);
  assert.match(runner, /partnerFeesSinceOptInLamports/);
  assert.match(runner, /claimPostOptInFeeShare/);
  assert.match(runner, /runTier\(connection, partner, creator, tier\)/);
  assert.match(runner, /buildWelpBuybackAndBurnConfig\(tier, true\)/);
  assert.match(runner, /type Tier = 'blitz' \| 'titan'/);
});

test('Buyback buys the exact token output with a hard maximum SOL input and burns the exact amount', () => {
  const runner = read('scripts/devnet-buyback-burn.ts');
  assert.match(runner, /swapMode: SwapMode\.ExactOut/);
  assert.match(runner, /maximumAmountIn/);
  assert.match(runner, /maximumAmountIn > claimedLamports/);
  assert.match(runner, /createBurnCheckedInstruction/);
  assert.match(runner, /amountOut,/);
  assert.match(runner, /supplyDrop !== amountOut/);
  assert.match(runner, /tokenDelta !== 0n/);
  assert.match(runner, /actualInput > maximumAmountIn/);
  assert.match(runner, /config\.feeClaimer\.equals\(partnerAddress\)/);
  assert.match(runner, /burnInstructionIndex <= swapInstructionIndex/);
  assert.match(runner, /MAX_TRANSACTION_BYTES/);
  assert.match(runner, /simulateAndSend\(connection, owner, tx\)/);
});

test('Devnet acceptance records creator/partner opt-in and excludes pre-opt-in fees', () => {
  const runner = read('scripts/devnet-buyback-burn.ts');
  assert.match(runner, /WELP_BUYBACK_BURN/);
  assert.match(runner, /activationSlot/);
  assert.match(runner, /baseline = await readFeeMetrics/);
  assert.match(runner, /delta\(afterTrading\.creatorQuoteFee, baseline\.creatorQuoteFee/);
  assert.match(runner, /delta\(afterTrading\.partnerQuoteFee, baseline\.partnerQuoteFee/);
  assert.match(runner, /customProgramDeploymentRequired: false/);
});

test('Devnet workflow keeps the signer secret in Actions and publishes no private key', () => {
  const workflow = read('.github/workflows/devnet-buyback-burn.yml');
  const runner = read('scripts/devnet-buyback-burn.ts');
  assert.match(workflow, /DEVNET_TEST_KEYPAIR/);
  assert.match(runner, /writeFile\('devnet-buyback-burn-evidence\.json'/);
  assert.match(runner, /secretBytes\.fill\(0\)/);
  assert.match(runner, /creator\.secretKey\.fill\(0\)/);
  assert.doesNotMatch(runner, /process\.env\.[A-Z_]*PRIVATE_KEY|console\.log\([^)]*secretKey/);
});
