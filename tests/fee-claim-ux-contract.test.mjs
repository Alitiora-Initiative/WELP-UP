import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../components/LaunchpadRewards.tsx', import.meta.url), 'utf8');
const browserTransactions = readFileSync(new URL('../lib/launchpad/browser-transactions.ts', import.meta.url), 'utf8');
const poolsRoute = readFileSync(new URL('../app/api/pools/route.ts', import.meta.url), 'utf8');

test('fee claim approval requires explicit acknowledgement when permanent account rent is created', () => {
  assert.match(component, /permanentAccountRentLamports > 0 && !rentAcknowledged/);
  assert.match(component, /That SOL stays locked in the account on-chain/);
  assert.match(component, /permanentRentExceedsClaim/);
  assert.match(component, /account rent is greater than the fee proceeds/);
  assert.match(component, /I understand the permanent account rent exceeds the claim proceeds/);
});

test('claim preview itemizes the exact permanent account and distinguishes temporary rent', () => {
  assert.match(browserTransactions, /Fee receiver SPL token account \(rent remains in this account\)/);
  assert.match(component, /Accounts that will keep rent after this transaction/);
  assert.match(component, /returned when the temporary wrapped-SOL account closes/);
});

test('uncertain claim signatures are persisted and block another attempt for the same wallet, pool and claim type', () => {
  assert.match(component, /welp\.mainnet\.pending-fee-claims\.v1/);
  assert.match(component, /window\.localStorage\.setItem\(PENDING_FEE_CLAIMS_KEY/);
  assert.match(component, /A previous claim attempt for this pool is unresolved/);
  assert.match(component, /previous .* claim has an unresolved outcome/);
  assert.match(component, /confirmed: true/);
  assert.match(component, /waiting for the verified pool balance to catch up/);
});

test('saved signature checks bind the transaction to the expected wallet, pool and claim discriminator', () => {
  assert.match(browserTransactions, /inspectWelpMainnetFeeClaimSignature/);
  assert.match(browserTransactions, /expectedDiscriminator = inputClaimDiscriminator/);
  assert.match(browserTransactions, /hasExpectedClaimInstruction/);
  assert.match(browserTransactions, /saved signature does not match this wallet, pool and fee-claim type/);
});

test('a user-requested or post-claim refresh bypasses shared cached fee balances', () => {
  assert.match(component, /forceFresh \? '\/api\/pools\?fresh=1' : '\/api\/pools'/);
  assert.match(component, /forceFresh \? 'no-store' : 'default'/);
  assert.match(poolsRoute, /searchParams\.get\('fresh'\) === '1'/);
  assert.match(poolsRoute, /forceFresh\s*\?\s*\{ 'Cache-Control': 'no-store' \}/);
});

test('the WELP pool-creation share button remains unavailable once the on-chain claimed bit is set', () => {
  assert.match(component, /canClaim\(pool, 'partner_creation'\) && !pool\.partnerPoolCreationFeeClaimed/);
  assert.match(component, /already claimed on-chain by the configured partner fee-claimer/);
});
