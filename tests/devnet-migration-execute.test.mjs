import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const script = readFileSync(new URL('../scripts/devnet-migration-execute.ts', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/devnet-funded-damm-migration.yml', import.meta.url), 'utf8');

test('funded migration uses the certified signer and archived immutable Devnet pools only', () => {
  assert.match(script, /DEVNET_TEST_KEYPAIR/);
  assert.match(script, /GhCXCeZN1PyaEdCr7TJSrjy1UGds5PzHy94WzbHs3mxr/);
  assert.match(script, /record\.poolAddress/);
  assert.match(script, /record\.titanPoolAddress/);
  assert.match(script, /record\.poolConfigAddress/);
  assert.match(script, /record\.titanPoolConfigAddress/);
  assert.match(script, /DEVNET_GENESIS_HASH/);
  assert.match(script, /config\.feeClaimer\.equals\(payer\.publicKey\)/);
});

test('funded migration requires explicit confirmation and enforces hard spend/chunk caps', () => {
  assert.match(script, /CONFIRM_DEVNET_EXECUTION !== 'true'/);
  assert.match(script, /maxBuyLamports > 20_000_000_000n/);
  assert.match(script, /chunkLamports > 2_000_000_000n/);
  assert.match(script, /SAFETY_RESERVE_LAMPORTS = 500_000_000n/);
  assert.match(script, /maxBuyLamports < availableForBuys \? maxBuyLamports : availableForBuys/);
});

test('near-graduation buys use SDK PartialFill only on insufficient liquidity and budget actual input', () => {
  assert.match(script, /SwapMode\.PartialFill/);
  assert.match(script, /isInsufficientLiquidityError\(error\)/);
  assert.match(script, /error instanceof DevnetSimulationError/);
  assert.match(script, /quote\.includedTransferFeeAmountIn\.toString\(\)/);
  assert.match(script, /spent \+= actualInputLamports/);
  assert.doesNotMatch(script, /spent \+= amountInLamports/);
  assert.match(script, /partial_fill_below_threshold/);
  assert.match(script, /No migration was attempted/);
});

test('buys are simulated and individually confirmed; no sell, fee claims, config init or pool creation', () => {
  assert.match(script, /swapQuote2/);
  assert.match(script, /client\.pool\.swap2/);
  assert.match(script, /simulateTransaction/);
  assert.match(script, /sendAndConfirmTransaction/);
  assert.doesNotMatch(script, /createConfig2|createPoolWithFirstBuy|claimPartnerTradingFee|claimCreatorTradingFee|swapBaseForQuote: true/);
});

test('migration only executes after the live reserve threshold and verifies DAMM positions', () => {
  assert.match(script, /quoteReserveRaw < threshold/);
  assert.match(script, /migrateToDammV2/);
  assert.match(script, /firstPositionNftKeypair/);
  assert.match(script, /secondPositionNftKeypair/);
  assert.match(script, /new CpAmm\(connection\)/);
  assert.match(script, /getAllPositionsByPool/);
  assert.match(script, /permanentLockedLiquidity/);
  assert.match(script, /archive\.forcedMigrationTests/);
});


test('DAMM v2 migration keeps the Meteora SDK compute-unit limit without adding a duplicate', () => {
  assert.match(script, /client\.migration\.migrateToDammV2/);
  assert.doesNotMatch(script, /addComputeBudget\(migrationBuild\.transaction/);
  assert.match(script, /migrationSimulationAttempted = true/);
});

test('manual workflow is main-only, explicit, Devnet-secret-backed, and never deploys Vercel', () => {
  assert.match(workflow, /workflow_dispatch/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /confirm_devnet_execution/);
  assert.match(workflow, /secrets\.DEVNET_TEST_KEYPAIR/);
  assert.match(workflow, /npm run launchpad:devnet-migration-execute/);
  assert.match(workflow, /public\/launchpad\/devnet-certifications\.json/);
  assert.doesNotMatch(workflow, /vercel deploy|mcp__Vercel|ACTIVE_CLUSTER/);
});
