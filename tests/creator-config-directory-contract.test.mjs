import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('verified directory only lists a DBC pool created by the leftover receiver in its WELP config', () => {
  const pools = read('app/api/pools/route.ts');
  const detail = read('app/api/pools/[mint]/route.ts');
  const portfolio = read('app/api/portfolio/[owner]/route.ts');

  assert.match(pools, /pool\.creator !== scan\.snapshot\.config\.leftoverReceiver/);
  assert.match(detail, /pool\.creator !== snapshot\.config\.leftoverReceiver/);
  assert.match(portfolio, /pool\.creator === scan\.snapshot\.config\.leftoverReceiver/);
});

test('Devnet directory discovery uses the verified Devnet tier fee claimer, not the Mainnet Trust address', () => {
  const verifier = read('lib/server/launchpad-config.ts');
  assert.match(verifier, /const discoveryFeeClaimer = ACTIVE_CLUSTER === 'devnet'/);
  assert.match(verifier, /defaults\.find\(\(snapshot\).*snapshot\.config\.feeClaimer/);
  assert.match(verifier, /bytes: discoveryFeeClaimer/);
  assert.match(verifier, /decoded\.feeClaimer !== discoveryFeeClaimer/);
});

test('revised Devnet E2E independently tests Blitz and Titan with the 5% cap and minimum-fee first buy', () => {
  const e2e = read('scripts/devnet-e2e.ts');
  assert.match(e2e, /endingFeeBps: 500/);
  assert.match(e2e, /MINIMUM_FUNDING_LAMPORTS = 120_000_000n/);
  assert.match(e2e, /config\.enableFirstSwapWithMinFee !== 1/);
  assert.match(e2e, /built\.antiSniper\.actualEndingFeeBps > 500/);
  assert.match(e2e, /const blitz = await runTierLifecycle/);
  assert.match(e2e, /const titan = await runTierLifecycle/);
  assert.doesNotMatch(e2e, /prior passed Blitz Devnet certification matching the current Blitz PoolConfig/);
  assert.match(e2e, /Skipping an older immutable WELP/);
});
