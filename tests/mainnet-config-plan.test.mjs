import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const cli = readFileSync(new URL('../scripts/mainnet-config.ts', import.meta.url), 'utf8');
const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const docs = readFileSync(new URL('../docs/MAINNET_CONFIG_TERMINAL.md', import.meta.url), 'utf8');
const launchpadConfig = readFileSync(new URL('../src/config/launchpad.ts', import.meta.url), 'utf8');

test('Mainnet terminal has explicit read-only status and separate tier planning commands', () => {
  assert.equal(packageJson.scripts['launchpad:mainnet:status'], 'node --experimental-strip-types scripts/mainnet-config.ts status');
  assert.equal(packageJson.scripts['launchpad:mainnet:plan'], 'node --experimental-strip-types scripts/mainnet-config.ts plan');
  assert.match(cli, /command === 'status'/);
  assert.match(cli, /command === 'plan'/);
  assert.match(cli, /tier !== 'blitz' && tier !== 'titan'/);
  assert.match(cli, /getMinimumBalanceForRentExemption/);
  assert.match(cli, /getFeeForMessage/);
  assert.match(cli, /buildWelpCurveConfig/);
  assert.match(cli, /MAINNET_GENESIS_HASH/);
  assert.match(cli, /getGenesisHash\(\)/);
  assert.doesNotMatch(cli, /process\.env\.HELIUS_RPC_URL/);
  assert.match(cli, /process\.env\.MAINNET_RPC_URL/);
});

test('planning stage cannot sign, send or activate Mainnet', () => {
  assert.doesNotMatch(cli, /sendTransaction\s*\(/);
  assert.doesNotMatch(cli, /sendRawTransaction\s*\(/);
  assert.doesNotMatch(cli, /signAndSendMeteoraTransaction/);
  assert.match(cli, /sendTransaction: false/);
  assert.match(cli, /Mainnet transaction execution is not implemented in this step/);
  assert.match(launchpadConfig, /ACTIVE_CLUSTER: SolanaCluster = 'mainnet-beta'/);
  assert.match(launchpadConfig, /MAINNET_DBC_CONFIG = ''/);
  assert.match(launchpadConfig, /MAINNET_TITAN_DBC_CONFIG = ''/);
});

test('runbook separates the 0.01 SOL token-pool fee from config rent', () => {
  assert.match(docs, /getMinimumBalanceForRentExemption/);
  assert.match(docs, /getFeeForMessage/);
  assert.match(docs, /0\.01 SOL Meteora pool-creation fee is separate/);
  assert.match(cli, /poolCreationFeePartnerLamports: built\.poolCreationFeeSplit\.partnerLamports/);
  assert.match(cli, /meteoraProtocol: 2_000/);
  assert.match(cli, /partnerFeeClaimer: 4_000/);
  assert.match(cli, /tokenCreator: 4_000/);
  assert.match(docs, /0\.009 SOL \(90%\)/);
  assert.match(docs, /0\.001 SOL \(10%\)/);
  assert.match(docs, /Never paste a seed phrase or private key/);
});

test('Mainnet read-only planner uses custom Blitz supply and creator-selected anti-sniper settings', () => {
  assert.match(cli, /parseConfigInput\(tier\)/);
  assert.match(cli, /Number\(rawSupply \?\? '1000000000'\)/);
  assert.match(cli, /tier === 'titan'[\s\S]*1_000_000_000/);
  assert.match(cli, /Meteora DBC base-token decimals must be 6, 7, 8 or 9/);
  assert.match(cli, /anti-sniper-duration/);
  assert.match(cli, /anti-sniper-decay/);
  assert.match(cli, /anti-sniper-ending-fee/);
  assert.match(cli, /actualSdkEndingFeePercent/);
  assert.match(cli, /WELP_CURVE_TARGETS.antiSniperMaxEndingFeeBps \/ 100/);
  assert.match(cli, /between 1% and 5%/);
  assert.match(launchpadConfig, /maxEndingFeeBps: 500/);
  assert.match(docs, /Blitz supply is custom-selected by the creator/);
  assert.match(docs, /Creator-selected: 1–1,000,000,000 whole tokens/);
});
