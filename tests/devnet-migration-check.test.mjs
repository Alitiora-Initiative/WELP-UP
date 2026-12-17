import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const script = readFileSync(new URL('../scripts/devnet-migration-check.ts', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/devnet-migration-check.yml', import.meta.url), 'utf8');

test('Devnet migration check reuses archived initialized configs and the persistent signer', () => {
  assert.match(script, /DEVNET_TEST_KEYPAIR/);
  assert.match(script, /record\.poolConfigAddress/);
  assert.match(script, /record\.titanPoolConfigAddress/);
  assert.match(script, /record\.poolAddress/);
  assert.match(script, /record\.titanPoolAddress/);
  assert.match(script, /existingConfigsReused: true/);
  assert.match(script, /configInitializationAttempted: false/);
  assert.match(script, /poolCreationAttempted: false/);
});

test('Devnet migration preflight never creates, signs, simulates or submits transactions', () => {
  assert.match(script, /client\.migration\.migrateToDammV2/);
  assert.match(script, /migrationSubmitted: false/);
  assert.doesNotMatch(script, /createConfig2|createPoolWithFirstBuy|sendAndConfirmTransaction|sendRawTransaction|sendTransaction|simulateTransaction/);
});

test('Devnet migration workflow is isolated to the reviewed branch and records only the archive', () => {
  assert.match(workflow, /feat\/creator-helius-broadcast-devnet-migration-record/);
  assert.match(workflow, /secrets\.DEVNET_TEST_KEYPAIR/);
  assert.match(workflow, /npm run launchpad:devnet-migration-check/);
  assert.match(workflow, /public\/launchpad\/devnet-certifications\.json/);
  assert.doesNotMatch(workflow, /refs\/heads\/main|vercel deploy|ACTIVE_CLUSTER/);
});
