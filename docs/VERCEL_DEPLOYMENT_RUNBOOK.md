# Vercel deployment runbook

## Stage 1 cluster

The production source defaults to Devnet. Do not switch a Vercel environment to Mainnet by adding an undocumented cluster environment variable. The public config values live in `src/config/launchpad.ts` and are deliberately blank until the account exists and passes on-chain verification.

## Existing environment names

Use only existing environment variables:

- `HELIUS_API_KEY` — server-side RPC key, optional.
- `HELIUS_RPC_URL` — server-side Mainnet HTTPS RPC endpoint, optional.
- `PINATA_JWT` — server-side metadata-pinning token, required for pinning.

No `PARTNER_PRIVATE_KEY`, new signer secret or new environment variable is part of Stage 1. Do not expose existing keys through `NEXT_PUBLIC_*`.

## Preview validation

1. Confirm the candidate branch has passing CI at the exact head SHA.
2. Confirm public config constants match the intended cluster.
3. Check `/api/pools`, `/api/pools/[mint]` and the candle route against real Devnet accounts.
4. Confirm the UI displays Devnet and keeps empty config states explicit.
5. Check `/launch` and `/rewards` at 375×667, laptop widths and 1440px+.
6. Test Wallet Standard flows and Trust Wallet's actual iOS DApp browser. Browser viewport emulation cannot certify an iOS wallet provider.
7. Confirm the Rewards Mainnet config card is only visible for the configured partner address while `MAINNET_DBC_CONFIG` is empty.

## Mainnet PoolConfig initialization

The founder uses the one-tap action in `/rewards`, from Trust Wallet's iOS DApp browser or another supported Mainnet Wallet Standard wallet. The browser constructs and simulates `createConfig2`, obtains live account-rent and transaction-fee estimates, requests a user signature and verifies the created account. The expected planning reserve is around 0.008185 SOL rent + 0.005 SOL gas buffer; approximately US$0.86 is a headroom budget, not a fixed fee quote.

Afterward, the founder copies the verified public address into `MAINNET_DBC_CONFIG` and deploys the config source update. Mainnet activation is not automatic and does not change the Devnet default. No one should paste a Mainnet address into the Devnet field.

## Rollback

Rollback to the last known-good application deployment using Vercel's deployment controls. Revert the corresponding Git commit if a source regression is present. Do not change config addresses or cluster settings during rollback without verifying the on-chain account and RPC cluster.
