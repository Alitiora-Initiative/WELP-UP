import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const home = readFileSync(new URL('../components/TerminalHome.tsx', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

test('homepage does not expose the retired development-fund feature', () => {
  assert.doesNotMatch(home, /home-development-fund|development-fund|DevelopmentFund/);
  assert.doesNotMatch(readme, /3,000 SOL|development fund/i);
});
