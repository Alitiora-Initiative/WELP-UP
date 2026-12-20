use anchor_lang::prelude::*;
use anchor_spl::{
    associated_token::AssociatedToken,
    token::{self, CloseAccount, Mint, Token, TokenAccount, TransferChecked},
};
use solana_sha256_hasher::hashv;

declare_id!("rxwPNwbP9FEsXEqGGJrhFcNiRvL4TZ9uVCxHnexFdBX");

const CAMPAIGN_SEED: &[u8] = b"campaign";
const CLAIM_BITMAP_SEED: &[u8] = b"claim-bitmap";
const MAX_ALLOCATION_COUNT: u32 = 100_000;
const MAX_PROOF_NODES: usize = 32;

#[program]
pub mod welp_community_rewards {
    use super::*;

    /// Creates a permanent campaign record and funds its PDA-controlled token vault.
    /// The funded amount must equal the sum of all allocation leaves in the published manifest.
    pub fn create_campaign(
        ctx: Context<CreateCampaign>,
        campaign_id: u64,
        merkle_root: [u8; 32],
        policy_hash: [u8; 32],
        snapshot_slot: u64,
        allocation_total: u64,
        allocation_count: u32,
        claim_deadline: i64,
    ) -> Result<()> {
        let clock = Clock::get()?;

        require!(merkle_root != [0; 32], RewardsError::InvalidMerkleRoot);
        require!(policy_hash != [0; 32], RewardsError::InvalidPolicyHash);
        require!(snapshot_slot > 0, RewardsError::InvalidSnapshotSlot);
        require!(snapshot_slot <= clock.slot, RewardsError::SnapshotFromFuture);
        require!(allocation_total > 0, RewardsError::InvalidAllocationTotal);
        require!(
            allocation_count > 0 && allocation_count <= MAX_ALLOCATION_COUNT,
            RewardsError::InvalidAllocationCount
        );
        require!(claim_deadline > clock.unix_timestamp, RewardsError::InvalidClaimDeadline);
        require!(
            ctx.accounts.creator_source.amount >= allocation_total,
            RewardsError::InsufficientCreatorBalance
        );

        let campaign_key = ctx.accounts.campaign.key();
        let bitmap_key = ctx.accounts.claim_bitmap.key();
        let vault_key = ctx.accounts.vault.key();
        let creator_key = ctx.accounts.creator.key();
        let mint_key = ctx.accounts.reward_mint.key();

        token::transfer_checked(
            CpiContext::new(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.creator_source.to_account_info(),
                    mint: ctx.accounts.reward_mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.creator.to_account_info(),
                },
            ),
            allocation_total,
            ctx.accounts.reward_mint.decimals,
        )?;

        let campaign = &mut ctx.accounts.campaign;
        campaign.creator = creator_key;
        campaign.reward_mint = mint_key;
        campaign.vault = vault_key;
        campaign.claim_bitmap = bitmap_key;
        campaign.campaign_id = campaign_id;
        campaign.merkle_root = merkle_root;
        campaign.policy_hash = policy_hash;
        campaign.snapshot_slot = snapshot_slot;
        campaign.allocation_total = allocation_total;
        campaign.claimed_total = 0;
        campaign.allocation_count = allocation_count;
        campaign.claimed_count = 0;
        campaign.claim_deadline = claim_deadline;
        campaign.bump = ctx.bumps.campaign;
        campaign.closed = false;

        let bitmap = &mut ctx.accounts.claim_bitmap;
        bitmap.campaign = campaign_key;
        bitmap.allocation_count = allocation_count;
        bitmap.bits = vec![0u8; bitmap_len(allocation_count)];
        bitmap.bump = ctx.bumps.claim_bitmap;

        emit!(CampaignCreated {
            campaign: campaign_key,
            creator: creator_key,
            reward_mint: mint_key,
            claim_bitmap: bitmap_key,
            merkle_root,
            policy_hash,
            snapshot_slot,
            allocation_total,
            allocation_count,
            claim_deadline,
        });

        Ok(())
    }

    /// Claims one indexed allocation. A shared bitmap prevents a wallet/index from being claimed twice.
    pub fn claim(
        ctx: Context<Claim>,
        index: u32,
        amount: u64,
        proof: Vec<[u8; 32]>,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let campaign_key = ctx.accounts.campaign.key();
        let claimant_key = ctx.accounts.claimant.key();

        require!(!ctx.accounts.campaign.closed, RewardsError::CampaignClosed);
        require!(now <= ctx.accounts.campaign.claim_deadline, RewardsError::ClaimWindowExpired);
        require!(amount > 0, RewardsError::InvalidClaimAmount);
        require!(index < ctx.accounts.campaign.allocation_count, RewardsError::InvalidAllocationIndex);
        require!(proof.len() <= MAX_PROOF_NODES, RewardsError::ProofTooLong);

        let leaf = hash_leaf(&campaign_key, index, &claimant_key, amount);
        require!(
            verify_merkle_proof(leaf, &proof, ctx.accounts.campaign.merkle_root),
            RewardsError::InvalidMerkleProof
        );

        let byte_index = (index / 8) as usize;
        let bit_mask = 1u8 << (index % 8);
        let current_byte = *ctx
            .accounts
            .claim_bitmap
            .bits
            .get(byte_index)
            .ok_or(RewardsError::BitmapIndexOutOfBounds)?;
        require!(current_byte & bit_mask == 0, RewardsError::AlreadyClaimed);

        let new_claimed_total = ctx
            .accounts
            .campaign
            .claimed_total
            .checked_add(amount)
            .ok_or(RewardsError::ArithmeticOverflow)?;
        require!(
            new_claimed_total <= ctx.accounts.campaign.allocation_total,
            RewardsError::AllocationLimitExceeded
        );
        require!(ctx.accounts.vault.amount >= amount, RewardsError::VaultUnderfunded);

        let campaign_id_bytes = ctx.accounts.campaign.campaign_id.to_le_bytes();
        let creator_key_for_seeds = ctx.accounts.campaign.creator;
        let mint_key_for_seeds = ctx.accounts.campaign.reward_mint;
        let bump_seed = [ctx.accounts.campaign.bump];
        let signer_seeds: &[&[u8]] = &[
            CAMPAIGN_SEED,
            creator_key_for_seeds.as_ref(),
            mint_key_for_seeds.as_ref(),
            campaign_id_bytes.as_ref(),
            bump_seed.as_ref(),
        ];
        let signer = &[signer_seeds];

        token::transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.reward_mint.to_account_info(),
                    to: ctx.accounts.claimant_destination.to_account_info(),
                    authority: ctx.accounts.campaign.to_account_info(),
                },
                signer,
            ),
            amount,
            ctx.accounts.reward_mint.decimals,
        )?;

        ctx.accounts.claim_bitmap.bits[byte_index] = current_byte | bit_mask;
        ctx.accounts.campaign.claimed_total = new_claimed_total;
        ctx.accounts.campaign.claimed_count = ctx
            .accounts
            .campaign
            .claimed_count
            .checked_add(1)
            .ok_or(RewardsError::ArithmeticOverflow)?;

        emit!(RewardClaimed {
            campaign: campaign_key,
            claimant: claimant_key,
            index,
            amount,
            claimed_total: new_claimed_total,
        });

        Ok(())
    }

    /// After the published deadline, the creator can recover only the unclaimed vault balance.
    /// The campaign and claim bitmap accounts remain on-chain as permanent records.
    pub fn close_expired_campaign(ctx: Context<CloseExpiredCampaign>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(now > ctx.accounts.campaign.claim_deadline, RewardsError::ClaimWindowStillOpen);
        require!(!ctx.accounts.campaign.closed, RewardsError::CampaignClosed);

        let campaign_key = ctx.accounts.campaign.key();
        let creator_key = ctx.accounts.creator.key();
        let unclaimed_amount = ctx.accounts.vault.amount;
        let claimed_total = ctx.accounts.campaign.claimed_total;
        let claimed_count = ctx.accounts.campaign.claimed_count;

        let campaign_id_bytes = ctx.accounts.campaign.campaign_id.to_le_bytes();
        let creator_key_for_seeds = ctx.accounts.campaign.creator;
        let mint_key_for_seeds = ctx.accounts.campaign.reward_mint;
        let bump_seed = [ctx.accounts.campaign.bump];
        let signer_seeds: &[&[u8]] = &[
            CAMPAIGN_SEED,
            creator_key_for_seeds.as_ref(),
            mint_key_for_seeds.as_ref(),
            campaign_id_bytes.as_ref(),
            bump_seed.as_ref(),
        ];
        let signer = &[signer_seeds];

        if unclaimed_amount > 0 {
            token::transfer_checked(
                CpiContext::new_with_signer(
                    ctx.accounts.token_program.key(),
                    TransferChecked {
                        from: ctx.accounts.vault.to_account_info(),
                        mint: ctx.accounts.reward_mint.to_account_info(),
                        to: ctx.accounts.creator_destination.to_account_info(),
                        authority: ctx.accounts.campaign.to_account_info(),
                    },
                    signer,
                ),
                unclaimed_amount,
                ctx.accounts.reward_mint.decimals,
            )?;
        }

        token::close_account(CpiContext::new_with_signer(
            ctx.accounts.token_program.key(),
            CloseAccount {
                account: ctx.accounts.vault.to_account_info(),
                destination: ctx.accounts.creator.to_account_info(),
                authority: ctx.accounts.campaign.to_account_info(),
            },
            signer,
        ))?;

        ctx.accounts.campaign.closed = true;

        emit!(CampaignClosed {
            campaign: campaign_key,
            creator: creator_key,
            unclaimed_amount,
            claimed_total,
            claimed_count,
        });

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(
    campaign_id: u64,
    merkle_root: [u8; 32],
    policy_hash: [u8; 32],
    snapshot_slot: u64,
    allocation_total: u64,
    allocation_count: u32,
    claim_deadline: i64
)]
pub struct CreateCampaign<'info> {
    #[account(
        mut,
        constraint = allocation_count > 0 && allocation_count <= MAX_ALLOCATION_COUNT
            @ RewardsError::InvalidAllocationCount
    )]
    pub creator: Signer<'info>,

    pub reward_mint: Account<'info, Mint>,

    #[account(
        mut,
        token::mint = reward_mint,
        token::authority = creator
    )]
    pub creator_source: Account<'info, TokenAccount>,

    #[account(
        init,
        payer = creator,
        space = 8 + Campaign::INIT_SPACE,
        seeds = [
            CAMPAIGN_SEED,
            creator.key().as_ref(),
            reward_mint.key().as_ref(),
            campaign_id.to_le_bytes().as_ref()
        ],
        bump
    )]
    pub campaign: Account<'info, Campaign>,

    #[account(
        init,
        payer = creator,
        space = 8 + 32 + 4 + 4 + ((allocation_count as usize + 7) / 8) + 1,
        seeds = [CLAIM_BITMAP_SEED, campaign.key().as_ref()],
        bump
    )]
    pub claim_bitmap: Account<'info, ClaimBitmap>,

    #[account(
        init,
        payer = creator,
        associated_token::mint = reward_mint,
        associated_token::authority = campaign
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(index: u32, amount: u64, proof: Vec<[u8; 32]>)]
pub struct Claim<'info> {
    #[account(
        mut,
        seeds = [
            CAMPAIGN_SEED,
            campaign.creator.as_ref(),
            campaign.reward_mint.as_ref(),
            campaign.campaign_id.to_le_bytes().as_ref()
        ],
        bump = campaign.bump,
        has_one = reward_mint,
        has_one = vault,
        has_one = claim_bitmap,
        constraint = !campaign.closed @ RewardsError::CampaignClosed
    )]
    pub campaign: Account<'info, Campaign>,

    #[account(
        mut,
        seeds = [CLAIM_BITMAP_SEED, campaign.key().as_ref()],
        bump = claim_bitmap.bump,
        constraint = claim_bitmap.campaign == campaign.key() @ RewardsError::InvalidClaimBitmap,
        constraint = claim_bitmap.allocation_count == campaign.allocation_count @ RewardsError::InvalidClaimBitmap
    )]
    pub claim_bitmap: Account<'info, ClaimBitmap>,

    pub claimant: Signer<'info>,

    pub reward_mint: Account<'info, Mint>,

    #[account(
        mut,
        token::mint = reward_mint,
        token::authority = campaign
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = reward_mint,
        token::authority = claimant
    )]
    pub claimant_destination: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct CloseExpiredCampaign<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,

    pub reward_mint: Account<'info, Mint>,

    #[account(
        mut,
        seeds = [
            CAMPAIGN_SEED,
            creator.key().as_ref(),
            reward_mint.key().as_ref(),
            campaign.campaign_id.to_le_bytes().as_ref()
        ],
        bump = campaign.bump,
        has_one = creator,
        has_one = reward_mint,
        has_one = vault,
        constraint = !campaign.closed @ RewardsError::CampaignClosed
    )]
    pub campaign: Account<'info, Campaign>,

    #[account(
        mut,
        token::mint = reward_mint,
        token::authority = campaign
    )]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = reward_mint,
        token::authority = creator
    )]
    pub creator_destination: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

#[account]
#[derive(InitSpace)]
pub struct Campaign {
    pub creator: Pubkey,
    pub reward_mint: Pubkey,
    pub vault: Pubkey,
    pub claim_bitmap: Pubkey,
    pub campaign_id: u64,
    pub merkle_root: [u8; 32],
    pub policy_hash: [u8; 32],
    pub snapshot_slot: u64,
    pub allocation_total: u64,
    pub claimed_total: u64,
    pub allocation_count: u32,
    pub claimed_count: u32,
    pub claim_deadline: i64,
    pub bump: u8,
    pub closed: bool,
}

#[account]
pub struct ClaimBitmap {
    pub campaign: Pubkey,
    pub allocation_count: u32,
    pub bits: Vec<u8>,
    pub bump: u8,
}

#[event]
pub struct CampaignCreated {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub reward_mint: Pubkey,
    pub claim_bitmap: Pubkey,
    pub merkle_root: [u8; 32],
    pub policy_hash: [u8; 32],
    pub snapshot_slot: u64,
    pub allocation_total: u64,
    pub allocation_count: u32,
    pub claim_deadline: i64,
}

#[event]
pub struct RewardClaimed {
    pub campaign: Pubkey,
    pub claimant: Pubkey,
    pub index: u32,
    pub amount: u64,
    pub claimed_total: u64,
}

#[event]
pub struct CampaignClosed {
    pub campaign: Pubkey,
    pub creator: Pubkey,
    pub unclaimed_amount: u64,
    pub claimed_total: u64,
    pub claimed_count: u32,
}

#[error_code]
pub enum RewardsError {
    #[msg("The Merkle root must not be zero.")]
    InvalidMerkleRoot,
    #[msg("The snapshot policy hash must not be zero.")]
    InvalidPolicyHash,
    #[msg("The snapshot slot must be greater than zero.")]
    InvalidSnapshotSlot,
    #[msg("The snapshot slot cannot be in the future.")]
    SnapshotFromFuture,
    #[msg("The total allocation must be greater than zero.")]
    InvalidAllocationTotal,
    #[msg("The allocation count must be between 1 and 100,000.")]
    InvalidAllocationCount,
    #[msg("The claim deadline must be in the future.")]
    InvalidClaimDeadline,
    #[msg("The creator token account does not contain enough reward tokens.")]
    InsufficientCreatorBalance,
    #[msg("The claim campaign is permanently closed.")]
    CampaignClosed,
    #[msg("The claim period has ended.")]
    ClaimWindowExpired,
    #[msg("The claim amount must be greater than zero.")]
    InvalidClaimAmount,
    #[msg("The allocation index is outside this campaign.")]
    InvalidAllocationIndex,
    #[msg("The Merkle proof contains too many nodes.")]
    ProofTooLong,
    #[msg("The Merkle proof is invalid for this wallet, index, amount, and campaign.")]
    InvalidMerkleProof,
    #[msg("This allocation index has already been claimed.")]
    AlreadyClaimed,
    #[msg("Claiming would exceed the campaign's funded allocation.")]
    AllocationLimitExceeded,
    #[msg("The campaign vault does not contain enough reward tokens.")]
    VaultUnderfunded,
    #[msg("The claim bitmap does not match this campaign.")]
    InvalidClaimBitmap,
    #[msg("The claim bitmap does not contain this index.")]
    BitmapIndexOutOfBounds,
    #[msg("Integer arithmetic overflow.")]
    ArithmeticOverflow,
    #[msg("The claim deadline has not passed yet.")]
    ClaimWindowStillOpen,
}

fn bitmap_len(allocation_count: u32) -> usize {
    (allocation_count as usize + 7) / 8
}

fn hash_leaf(campaign: &Pubkey, index: u32, claimant: &Pubkey, amount: u64) -> [u8; 32] {
    let index_bytes = index.to_le_bytes();
    let amount_bytes = amount.to_le_bytes();
    hashv(&[
        &[0u8],
        campaign.as_ref(),
        index_bytes.as_ref(),
        claimant.as_ref(),
        amount_bytes.as_ref(),
    ])
    .to_bytes()
}

fn hash_parent(left: [u8; 32], right: [u8; 32]) -> [u8; 32] {
    let (first, second) = if left <= right { (left, right) } else { (right, left) };
    hashv(&[&[1u8], first.as_ref(), second.as_ref()]).to_bytes()
}

fn verify_merkle_proof(
    leaf: [u8; 32],
    proof: &[[u8; 32]],
    expected_root: [u8; 32],
) -> bool {
    let mut node = leaf;
    for sibling in proof {
        node = hash_parent(node, *sibling);
    }
    node == expected_root
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merkle_parent_is_order_independent() {
        let left = [1u8; 32];
        let right = [2u8; 32];
        assert_eq!(hash_parent(left, right), hash_parent(right, left));
    }

    #[test]
    fn leaf_binds_campaign_index_wallet_and_amount() {
        let campaign = Pubkey::new_unique();
        let claimant = Pubkey::new_unique();
        let base = hash_leaf(&campaign, 7, &claimant, 500);

        assert_ne!(base, hash_leaf(&campaign, 8, &claimant, 500));
        assert_ne!(base, hash_leaf(&campaign, 7, &claimant, 501));
        assert_ne!(base, hash_leaf(&Pubkey::new_unique(), 7, &claimant, 500));
        assert_ne!(base, hash_leaf(&campaign, 7, &Pubkey::new_unique(), 500));
    }

    #[test]
    fn two_leaf_proof_verifies_and_wrong_leaf_fails() {
        let campaign = Pubkey::new_unique();
        let alice = Pubkey::new_unique();
        let bob = Pubkey::new_unique();
        let alice_leaf = hash_leaf(&campaign, 0, &alice, 100);
        let bob_leaf = hash_leaf(&campaign, 1, &bob, 200);
        let root = hash_parent(alice_leaf, bob_leaf);

        assert!(verify_merkle_proof(alice_leaf, &[bob_leaf], root));
        assert!(!verify_merkle_proof(hash_leaf(&campaign, 0, &alice, 101), &[bob_leaf], root));
    }

    #[test]
    fn bitmap_uses_one_bit_per_recipient() {
        let mut bits = vec![0u8; bitmap_len(10)];
        let index = 9u32;
        let byte_index = (index / 8) as usize;
        let mask = 1u8 << (index % 8);

        assert_eq!(bits.len(), 2);
        assert_eq!(bits[byte_index] & mask, 0);
        bits[byte_index] |= mask;
        assert_ne!(bits[byte_index] & mask, 0);
    }
}
