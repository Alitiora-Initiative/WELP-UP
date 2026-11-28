#!/usr/bin/env node
import { spawnSync } from 'node:child_process';

console.error('WELP mainnet activation is deliberately not enabled in this staging release.');
console.error('Run npm run mainnet:preflight for the read-only budget and release-gate report.');
console.error('The deployable registry/splitter, complete provider SDK adapters and audited fee-claim settlement are not present.');
console.error('The Devnet deploy command does not deploy anything to Mainnet.');
console.error('No Mainnet transaction was signed or submitted.');
const result = spawnSync(process.execPath, ['scripts/preflight-budget-check.mjs'], { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exitCode = 2;
