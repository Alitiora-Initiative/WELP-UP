# WELP Community Rewards v1 — Solana prototype

**Status: prototype only. Local build and Devnet testing are required before any public use. It is not audited and is not approved for Mainnet.**

This is a separate Anchor workspace. It does not replace Meteora DBC, change any WELP PoolConfig, or move WELP creator/partner trading fees.

## What it does

A creator can fund a rewards campaign with an existing **legacy SPL token** they already hold. The program stores a fixed Merkle root and snapshot details, holds the exact allocation in a program-controlled token vault, and lets each indexed recipient claim once. After the published deadline, the creator can recover only the tokens that remain unclaimed.

The four on-chain actions are:

1. `create_campaign` — creates the campaign PDA, claim-bitmap PDA and reward vault, then transfers the full allocation from the creator's token account.
2. `claim` — verifies the recipient, index and amount against the campaign Merkle root; sets that index's bit; transfers the reward.
3. `close_expired_campaign` — callable only by the creator after the deadline; sends the remaining tokens back and closes the empty vault.
4. The campaign and bitmap accounts remain on-chain after closing as the permanent record. The root, policy hash and allocation cannot be edited.

There is no staking, no WELP token, no fee-sharing, no minting, no admin root replacement, and no emergency withdrawal path. A one-slot balance snapshot proves ownership at that slot only; it does not prove that a wallet held continuously before or after it.

## Important limits in v1

- Legacy SPL Token only. Token-2022 transfer hooks and transfer-fee mints are not supported.
- Maximum 100,000 allocation entries per campaign.
- The allocation index is part of each Merkle leaf. The off-chain builder sorts recipients by raw public-key bytes and assigns stable indexes.
- A single bitmap PDA stores one claim bit per recipient. This keeps rent much lower than creating a separate claim account for every holder, but claims for one campaign share a writable bitmap account and are therefore serialized by Solana's account-locking rules.
- Claimants must have a destination token account for the reward mint. The website should check this and create the recipient ATA in the same wallet-approved transaction when missing.
- Creators must reserve enough of their existing token supply before creating a campaign. The program cannot mint more tokens.
- The creator pays campaign, bitmap and vault account rent plus transaction fees. The creator funds exactly the published allocation total.
- The creator can reclaim unclaimed rewards only after the deadline. Claimed rewards cannot be clawed back by this program.

## $2 budget boundary

The first $2 is a **prototype budget**, not a Mainnet deployment budget:

| Item | Prototype cost |
|---|---:|
| Anchor/Rust code and tests | $0 software licence |
| Local compilation and unit tests | $0 |
| Devnet SOL for testing | Faucet-funded, subject to faucet limits |
| Mainnet program deployment, account rent and security audit | Not covered |

Do not send the $2 to a wallet, pay a deployment site, or connect the WELP Mainnet fee wallet for this prototype. Mainnet deployment requires a separate live rent/transaction quote, a funded deployer, security review and explicit release approval. Program binary size affects the deployment cost, so it must be measured after the final SBF build rather than guessed now.

## Toolchain

The workspace pins Anchor 1.2.1 and Solana CLI 4.1.2. Anchor 1.2.1 is the selected stable v1 toolchain for this scaffold. Anchor's Windows setup guidance recommends WSL; run the commands below in Ubuntu/WSL, not Windows PowerShell.

Install the toolchain using the official Anchor/Anza instructions:

```bash
# In Ubuntu / WSL
sh -c "$(curl -sSfL https://release.anza.xyz/v4.1.2/install)"

cargo install --git https://github.com/otter-sec/anchor avm --force
avm install 1.2.1
avm use 1.2.1

rustc --version
cargo --version
solana --version
anchor --version
```

## Build the program without using a Mainnet wallet

From the WELP-UP repository root:

```bash
cd solana-rewards

# Use a dedicated Devnet wallet; do not overwrite your normal Solana keypair.
solana config set --url devnet
solana-keygen new --outfile "$HOME/.config/solana/welp-rewards-devnet.json"
solana config set --keypair "$HOME/.config/solana/welp-rewards-devnet.json"

# Generate a separate program keypair locally. It is ignored by git.
mkdir -p target/deploy
if [ ! -f target/deploy/welp_community_rewards-keypair.json ]; then
  solana-keygen new --no-bip39 --silent --outfile target/deploy/welp_community_rewards-keypair.json
fi

# Sync the generated public key into Anchor.toml and lib.rs.
anchor keys sync

# Confirm the active cluster before requesting Devnet SOL.
solana config get
solana airdrop 1
solana balance

# Compile and run the Rust unit tests.
anchor build
cargo test --manifest-path programs/community_rewards/Cargo.toml
```

The first `solana-keygen new` command prints a recovery phrase for the Devnet wallet. Keep it private. The program keypair under `target/deploy` is also private and must never be committed, pasted into chat, or uploaded. The checked-in program ID is only a bootstrap value; `anchor keys sync` replaces it with the public key of your locally generated program keypair.

## Build a snapshot manifest and Merkle proofs

The builder uses the repository's existing `@solana/web3.js` dependency. It derives the exact campaign PDA using the same seeds as the Rust program, sorts recipients deterministically, rejects duplicate wallets and floating-point amounts, and produces a manifest digest.

Input must follow `examples/rewards-input.schema.json`. The `amount` for every recipient is an integer string in the reward token's smallest units. Example: for a 6-decimal token, 1.25 tokens is `"1250000"`, not `1.25`.

```bash
node scripts/build-merkle.mjs ./my-rewards-input.json ./out/rewards-manifest.json
```

The output contains the campaign PDA, allocation count and total, policy hash, Merkle root, each holder's index/amount/proof, and a SHA-256 digest for the canonical manifest. Upload/pin that exact manifest before asking users to claim. Do not silently regenerate or change it after the campaign is created.

Run the off-chain builder tests from the repository root:

```bash
npm.cmd test
```

## Required sequence before real claims

1. Take a finalized token-account snapshot at one recorded slot. Aggregate all token accounts by owner; publish how pool vaults, LP/escrow accounts, burn addresses, team wallets and minimum balances are treated.
2. Reconcile the sum of allocations to the exact funded amount. Publish the snapshot slot, policy JSON, manifest digest, claim deadline and refund rule.
3. Build the manifest after the final program ID is known. Derive the campaign PDA from the program ID, creator, reward mint and unique campaign ID.
4. Simulate and inspect the create transaction. It must create the campaign, bitmap and vault and transfer exactly the stated allocation.
5. Test valid claims, invalid proof, wrong wallet, wrong index, modified amount, duplicate claim, expired claim, underfunded vault and creator refund on Devnet.
6. Add a separate frontend/API integration only after the IDL is generated and the transaction flow is verified.
7. Obtain independent Solana program security review and a reviewed deployment-cost quote before considering Mainnet.

## Security notes

- The creator and reward mint are bound into the campaign PDA.
- The leaf binds campaign PDA, allocation index, recipient public key and exact u64 amount with a domain prefix. Parent nodes are hashed in sorted order with a different domain prefix.
- The claim bitmap blocks duplicate indexes even if a recipient submits a valid proof more than once.
- The campaign's maximum claimed total cannot exceed its funded allocation.
- PDA signer seeds come from validated campaign state.
- The token program is the canonical legacy SPL Token program through Anchor's typed `Program<Token>` account.
- There is intentionally no mutable root, pause authority, delegate, fee, or early withdrawal.
- Snapshot correctness is an off-chain responsibility. The contract verifies inclusion in the committed root; it cannot independently prove the RPC snapshot was complete or fair.

This code is a starting point for engineering review, not a security audit or a guarantee of token value, project safety or holder eligibility.
