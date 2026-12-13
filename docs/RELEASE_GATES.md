# Stage 1 verification and release gates

A source-code target is not a transaction receipt. Use these gates to keep simulated, on-chain confirmed and unverified results distinct.

## Required checks

Run from a clean checkout:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm run test:responsive
npm audit --audit-level=moderate
npm audit --omit=dev --audit-level=moderate
```

GitHub Actions additionally checks Rust packages still present in the repository; those checks do not deploy a Stage 1 program. The app's target responsive widths are 375×667, 1024–1366px and 1440px+.

## Configuration checks

- `ACTIVE_CLUSTER` is `devnet`.
- `PARTNER_FEE_CLAIMER` is the published partner address.
- `DEVNET_DBC_CONFIG` and `MAINNET_DBC_CONFIG` are blank until independently created and verified on their own cluster.
- The config account is owned by Meteora DBC and its discriminator/layout and every target field decode successfully.
- The quote mint is WSOL, the migration option is DAMM v2, the quote reserve threshold is 35 SOL, and the token/fee settings match the canonical builder.
- A public PoolConfig address must be queried on the same cluster as the configured RPC.

## Wallet and transaction checks

- No private signing key or seed phrase is in browser code, source, server environment or CI.
- Every user write is built through the Meteora SDK and simulated against the active cluster before the wallet prompt.
- Wallet Standard account address and chain are verified. Trust Wallet provider address is compared with the configured authority before signing.
- Locally generated mint/config/position keypairs never leave process/browser memory, are not written to a file and are cleared after their transaction lifecycle.
- A signature shown as successful is confirmed and the resulting pool/config/fee state is re-read.
- A failed simulation, wallet rejection, wrong cluster, expired blockhash or failed confirmation is surfaced as an error—not a success badge.

## Live Devnet E2E

The required live script must produce verifiable receipts for:
1. ephemeral payer funding, including exact RPC/faucet failure body if funding is blocked;
2. DBC PoolConfig creation using the public partner fee claimer;
3. a real test token/pool with atomic initial buy;
4. a later buy and sell on the curve;
5. `GET /api/pools` and `GET /api/pools/[mint]` for the real mint, including price, FDV/market-cap definition, migration progress and successful trade history;
6. non-empty candles derived from real trade history;
7. creator and partner claims signed by the ephemeral authority on an isolated temporary config, with native SOL balance increase verified after subtracting transaction fee;
8. migration readiness read from the real quote reserve/threshold; actual DAMM v2 migration only when ready, then read-back verification.

The permanent public WELP config retains `PARTNER_FEE_CLAIMER`. The isolated claim-test config uses the ephemeral payer as both creator and fee claimer; this does not replace the public partner identity.

## Graduation and LP lock

- DBC migration alone is not proof of an LP lock.
- Re-read the official DAMM v2 pool and decode each associated Position account.
- Confirm positive permanent-locked liquidity, zero unlocked liquidity and zero vested liquidity.
- Confirm each position's canonical position-NFT custody account holds exactly one matching NFT.
- Any missing or inconsistent evidence leaves `lpLock = unverified`.

## Mainnet admin action

The Rewards admin card is visible only when `MAINNET_DBC_CONFIG` is empty and the connected wallet matches the configured partner public key. It must calculate account rent and network-fee estimates from Mainnet RPC, simulate the exact `createConfig2` transaction, and verify the resulting account after wallet confirmation. Creating the PoolConfig does not switch `ACTIVE_CLUSTER` or activate Mainnet discovery: the founder must explicitly set the verified public address in `MAINNET_DBC_CONFIG` and deploy that source update.

## Merge gate

Merge only when the exact PR head has passing lint, TypeScript, tests, production build, responsive checks, dependency and secret scans, plus a successful live Devnet lifecycle. If a faucet blocks funding, report the exact error and leave the live lifecycle and final certification incomplete. Never merge a code-only simulation as a certified on-chain release.