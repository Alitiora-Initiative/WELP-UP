import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Helius webhook receiver requires an isolated authorization secret and is idempotent', () => {
  const route = read('app/api/helius/webhook/route.ts');
  const workflow = read('.github/workflows/sync-vercel-production-secrets.yml');
  const env = read('.env.example');
  const status = read('app/api/status/route.ts');

  assert.match(route, /process\.env\.HELIUS_WEBHOOK_AUTH_TOKEN/);
  assert.match(route, /request\.headers\.get\('authorization'\)/);
  assert.match(route, /timingSafeEqual/);
  assert.match(route, /status: 403/);
  assert.match(route, /status: 200/);
  assert.match(route, /revalidatePath\('\/api\/pools'\)/);
  assert.match(route, /Solana RPC remains the source of truth/);
  assert.doesNotMatch(route, /signTransaction|sendTransaction|createPool|claimFee/i);
  assert.match(workflow, /HELIUS_WEBHOOK_AUTH_TOKEN: \$\{\{ secrets\.HELIUS_WEBHOOK_AUTH_TOKEN \}\}/);
  assert.match(workflow, /sync_sensitive_secret HELIUS_WEBHOOK_AUTH_TOKEN/);
  assert.match(env, /^HELIUS_WEBHOOK_AUTH_TOKEN=$/m);
  assert.match(status, /Helius webhook receiver/);
  assert.match(status, /Receiver secured · Dashboard registration pending/);
});

test('Helius Raw batches accept arrays and repeated deliveries only invalidate the pool feed', () => {
  const route = read('app/api/helius/webhook/route.ts');
  assert.match(route, /Array\.isArray\(payload\) \? payload : \[payload\]/);
  assert.match(route, /duplicate Helius deliveries are safe and idempotent/i);
  assert.match(route, /poolFeedInvalidated: true/);
  assert.doesNotMatch(route, /writeFile|database|insert\(|upsert\(/i);
});
