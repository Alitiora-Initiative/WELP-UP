# WELP UP — $100 lean architecture and November 2027 activation plan

Planning status: 29 November 2026. WELP-owned protocol work is in an integration/staging phase. The $100 amount is a future target, not a funded balance, live quote, or guarantee that all rent, configurations and transaction fees will fit. The intended activation window is late November 2027, subject to the release gates below.

## Architecture decision

WELP will avoid writing and maintaining a bespoke bonding curve where established launch protocols can provide the core market mechanics.

- Meteora Dynamic Bonding Curve (DBC) is the planned provider for custom curves, partner fee routing and graduation to Meteora DAMM. DBC token configurations support 6–9 decimals. WELP's general mint validator may permit 0–9, but this provider does not accept every precision in that range.
- Raydium LaunchLab is planned for LaunchLab creation, platform-fee configuration and graduation to Raydium CPMM. WELP must validate decimals, supply, curve configuration and fees against the exact pinned SDK and live GlobalConfig / PlatformConfig. Its adapter remains disabled until this work is complete.
- Pump.fun via PumpPortal remains a separate legacy rail. It uses Pump's own fixed token parameters and is not a WELP-operated curve.
- The planned WELP registry and fee-splitter programs are not implemented as deployable production programs in the current repository. The existing launchpad crate is not a replacement for either planned program.

No SDK builder, provider config, fee-claim route or WELP-controlled graduation flow is marked live until its transaction is built, user-signed, confirmed on the target cluster and reconciled from chain state.

## $100 planning allocation

| Allocation | USD target | Scope |
|---|---:|---|
| Programs and provider configurations | $80 | Lean registry/splitter work, account setup, build and verification reserve |
| Official WELPUP token launch | $10 | Planned 200,000,000 supply with 6 decimals; creator-paid network costs must be measured separately |
| Jupiter referral accounts and operations | $10 | Referral token accounts for supported fee mints and operating reserve |
| Total | $100 | Future target only |

The previous 3,000 SOL development-fund target is retired. The $100 target must not be advertised as sufficient without live preflight. SOL/USD, account rent, compiled program sizes, priority fees, provider-specific configuration costs and token-creation costs must be read at execution time. The historical $69.54/SOL and 1.4380 SOL conversion are not live prices.

## Current implementation boundaries

- Market-data feeds are mainnet-derived research data. Feed data is not proof that a Devnet program or pool exists.
- The current Pump.fun route is a separate Mainnet path. It does not make WELP the owner of Pump's curve or fee schedule.
- The current WELP custom Anchor launch rail remains gated by an executable program on the selected cluster and explicit environment release flags. It is not Meteora DBC or Raydium LaunchLab.
- Jupiter Swap API v2 order/execute is Mainnet-only. Devnet mode returns a structured unsupported response rather than returning a Mainnet transaction to a Devnet wallet.
- Jupiter chooses a feeMint for each order and requires an initialized referralTokenAccount for that mint. The order route now verifies the deterministic associated token account for the selected feeMint, checks its token-program ownership, mint and referral authority, and checks that Jupiter confirms the configured referral account and fee rate before returning a signable transaction. Missing accounts remain blocked. Jupiter currently retains 20% of the integrator fee; a 50 bps request is not 50 bps net WELP revenue. This route does not implement the proposed 60/40 treasury splitter.
- The Vault page is a non-custodial fee-readiness console. It does not display invented claimable earnings or enable claims until provider-specific on-chain claim flows are implemented.

## Devnet staging

Use Vercel Preview or a local environment for Devnet configuration. Do not change Vercel Production to Devnet as a shortcut.

Set these only in a non-production staging environment:

- NEXT_PUBLIC_SOLANA_CLUSTER=devnet
- NEXT_PUBLIC_SOLANA_RPC_URL=https://api.devnet.solana.com
- SOLANA_CLUSTER=devnet
- SOLANA_RPC_URL=https://api.devnet.solana.com
- WELP_LAUNCHPAD_DEVNET_ENABLED=false
- WELP_LAUNCHPAD_DEVNET_SECURITY_REVIEWED=false

The browser wallet provider follows NEXT_PUBLIC_SOLANA_CLUSTER; server-side launch, swap and account checks follow SOLANA_CLUSTER / SOLANA_RPC_URL. Public market feeds remain mainnet-derived research data. Jupiter Swap API v2 aggregation is not a Devnet swap engine.

The manual npm run devnet:deploy command uses a local Devnet-only deployer keypair and a locally-generated program keypair. It synchronizes the public program ID in the Rust source, Anchor config and client builder, builds the Anchor workspace, and deploys only the existing welp_launchpad program to the Devnet RPC. The private program keypair stays under target/deploy (Git-ignored). The operator must review and commit the public ID changes before using a Preview website. The existing welp_vault source explicitly remains a local-validator-only scaffold and is not deployed. This command does not deploy the planned registry/splitter or configure DBC, LaunchLab or Jupiter referral accounts.

## Read-only Mainnet budget preflight

Run npm run mainnet:preflight. It uses a separate WELP_MAINNET_RPC_URL (never the Devnet SOLANA_RPC_URL), obtains a current SOL/USD reference from Jupiter Price API v3, reads a public deployer address and Mainnet balance, and queries Mainnet rent-exemption costs for the registry/splitter artifacts. It estimates measured program rent against the $80 programs/configurations allocation and reports unknown provider/account costs as blockers. It is read-only; it does not sign, deploy, initialize accounts or transfer funds.

The command deliberately reports NOT READY while the new registry/splitter source and artifacts, provider cost measurements, independent review evidence, or explicit operator approval are absent.

## Mainnet activation gates

No one-command Mainnet deployment is enabled in this phase. It would be misleading to create automation that assumes unimplemented registry/splitter programs, SDK adapters, fee accounts and audit evidence already exist. Before a future activation runner may be enabled:

1. Implement registry and splitter programs with checked arithmetic, signer constraints, pause/revoke controls, and the required SOL plus SPL/Token-2022 claim/distribution rules.
2. Implement and pin the Meteora DBC and Raydium LaunchLab SDK adapters. Verify provider program IDs, config accounts, fees, supported token precision, instruction order and account ownership.
3. Add tests for supply/decimals boundaries, account composition, fee distribution, claim authority, failed CPI behaviour and replay protection. Build SBF binaries with reproducible toolchains.
4. Deploy only to Devnet using dedicated Devnet keypairs. Exercise launch, buy, sell, graduation, fee accrual and fee claims against actual Devnet program state. Never use Mainnet keys for staging.
5. Verify the Jupiter referral token account for every feeMint the order flow can select. Validate fee amount and destination from a real order and confirmed transaction.
6. Complete independent Solana/Anchor security review, remediate critical/high findings, and record the report hash and reviewed binary hashes.
7. Recalculate budget items using live price and rent. A failed preflight blocks activation.
8. In the late-November 2027 window, or later if gates remain open, explicitly approve the Mainnet release. Verify program IDs, bytecode, upgrade authorities, fee accounts and recipients before opening any WELP-owned UI action.
9. Keep every user money-moving action wallet-signed. WELP must never request or store a user's seed phrase or private key.

## References

- Meteora Dynamic Bonding Curve SDK: https://github.com/MeteoraAg/dynamic-bonding-curve
- Raydium LaunchLab SDK: https://docs.raydium.io/raydium/launchlab/launchlab-sdk
- Jupiter Swap API v2: https://developers.jup.ag/docs/swap/order-and-execute
- Jupiter Referral setup and fee-mint accounts: https://developers.jup.ag/docs/swap/order-and-execute#referral-fees
