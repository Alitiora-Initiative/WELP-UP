# Dependency and wallet security

## Signing model

WELP has no server-side wallet signer. User transactions are created by the official Meteora DBC/DAMM v2 SDKs, simulated locally against the selected Solana cluster and passed to Wallet Standard or Trust Wallet for user approval. No `PARTNER_PRIVATE_KEY`, mnemonic, seed phrase, new environment variable or server-side signing endpoint is required.

Ephemeral mint, config and migration-position keypairs are generated in browser/process memory only. Their secret byte arrays are cleared after the corresponding transaction lifecycle. Never log, serialize to disk, upload or commit secret key material.

## SDK boundary

- `@meteora-ag/dynamic-bonding-curve-sdk` — DBC PoolConfig, pool, quote, swap, claims and DAMM v2 migration builder.
- `@meteora-ag/cp-amm-sdk` — DAMM v2 pool quote/swap and position state.
- `@solana/web3.js` and SPL Token libraries — Solana transaction, account and token primitives.
- `@solana/kit-plugin-wallet` — Wallet Standard account connection.

Keep SDK pins and the npm lockfile synchronized. Review upstream changelogs and advisories before dependency updates. The repository retains a local `bigint-buffer` compatibility fork to mitigate the advisory associated with the upstream 1.1.5 dependency until an upstream patched release is suitable; it is a maintained local implementation, not an upstream release or independent security audit. Its byte-level behaviour and edge cases must remain regression-tested.

## Transaction safety requirements

- Read and validate the active-cluster DBC PoolConfig and pool before constructing a transaction.
- Use bounded integer amounts, exact decimals and explicit minimum-output slippage.
- Set fee payer and fresh blockhash before simulation.
- Simulate the exact transaction with any non-wallet partial signatures attached.
- Verify the wallet address/authority and cluster.
- Confirm the submitted signature and re-read the resulting account state.
- Never trust a frontend redirect, UI toast, cached state or an RPC result from the wrong cluster as proof of success.

## LP locks

A migrated flag is not a lock proof. Use the DAMM v2 decoder to inspect the position's permanent/unlocked/vested liquidity and verify the canonical position NFT custody token account. Use “unverified” whenever any of those checks cannot be completed.

## CI

The pull-request pipeline runs secret scanning, dependency audits, unit/integration tests, TypeScript, ESLint, Next.js production build and browser viewport tests. A green build is necessary but is not an audit of Meteora or a substitute for live Devnet tests, independent review or real Trust Wallet iOS validation.

Do not add secrets to source control, issue descriptions, build output, browser bundles or transaction metadata. Only the existing environment variables documented in the root README may be used.