import { createHash } from 'node:crypto';
import { PublicKey } from '@solana/web3.js';

export const POW_FAUCET_PROGRAM_ID = new PublicKey(
  'PoWSNH2hEZogtCg1Zgm51FnkmJperzYDgPK4fvs8taL',
);
export const POW_FAUCET_MIN_REWARD_LAMPORTS = 895_880n;

const DIFFICULTY_ACCOUNT_DISCRIMINATOR = createHash('sha256')
  .update('account:Difficulty')
  .digest()
  .subarray(0, 8);

export type PowFaucetCandidate = {
  spec: PublicKey;
  source: PublicKey;
  difficulty: number;
  amount: bigint;
};

export type PowFaucetSpecAccount = {
  pubkey: PublicKey;
  account: {
    owner: PublicKey;
    data: Buffer | Uint8Array;
  };
};

/**
 * Decode canonical Anchor Difficulty accounts returned by the official
 * devnet-pow program scan. This validates owner, discriminator, Borsh fields,
 * the canonical spec PDA, and a bounded difficulty before a faucet is used.
 */
export function decodePowFaucetSpecAccounts(
  accounts: readonly PowFaucetSpecAccount[],
  maxDifficulty = 3,
): PowFaucetCandidate[] {
  const decoded: PowFaucetCandidate[] = [];

  for (const { pubkey, account } of accounts) {
    if (!account.owner.equals(POW_FAUCET_PROGRAM_ID)) continue;

    const data = Buffer.from(account.data);
    if (data.length !== 17) continue;
    if (!data.subarray(0, 8).equals(DIFFICULTY_ACCOUNT_DISCRIMINATOR)) continue;

    const difficulty = data.readUInt8(8);
    const amount = data.readBigUInt64LE(9);
    if (difficulty < 1 || difficulty > maxDifficulty) continue;
    if (amount < POW_FAUCET_MIN_REWARD_LAMPORTS) continue;

    const difficultySeed = Buffer.from([difficulty]);
    const amountSeed = Buffer.alloc(8);
    amountSeed.writeBigUInt64LE(amount);
    const [expectedSpec] = PublicKey.findProgramAddressSync(
      [Buffer.from('spec'), difficultySeed, amountSeed],
      POW_FAUCET_PROGRAM_ID,
    );
    if (!expectedSpec.equals(pubkey)) continue;

    const [source] = PublicKey.findProgramAddressSync(
      [Buffer.from('source'), pubkey.toBuffer()],
      POW_FAUCET_PROGRAM_ID,
    );
    decoded.push({ spec: pubkey, source, difficulty, amount });
  }

  return decoded;
}
