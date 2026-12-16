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

test('the existing passed Devnet lifecycle archive remains test-only evidence', () => {
  const archive = read('public/launchpad/devnet-certifications.json');
  const evidence = read('components/DevnetEvidencePage.tsx');
  assert.match(archive, /"network": "devnet"/);
  assert.match(archive, /"status": "passed"/);
  assert.match(evidence, /DEVNET · TEST ONLY/);
  assert.doesNotMatch(read('src/config/launchpad.ts'), /export const ACTIVE_CLUSTER: SolanaCluster = 'devnet'/);

});
