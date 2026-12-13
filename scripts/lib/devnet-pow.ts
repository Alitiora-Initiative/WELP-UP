import { createHash } from 'node:crypto';
import { PublicKey } from '@solana/web3.js';

export function encodeBase58(bytes: Uint8Array): string {
  const alphabet = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let leadingZeroes = 0;
  while (leadingZeroes < bytes.length && bytes[leadingZeroes] === 0) leadingZeroes += 1;

  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  let encoded = '';
  while (value > 0n) {
    const remainder = Number(value % 58n);
    encoded = alphabet[remainder] + encoded;
    value /= 58n;
  }
  return '1'.repeat(leadingZeroes) + encoded;
}

export const POW_FAUCET_PROGRAM_ID = new PublicKey(
  'PoWSNH2hEZogtCg1Zgm51FnkmJperzYDgPK4fvs8taL',
);
export const POW_FAUCET_MIN_REWARD_LAMPORTS = 895_880n;
// The upstream devnet-pow CLI requests an RPC airdrop when its payer has less than 5,000 lamports.
export const POW_MINIMUM_PAYER_BALANCE_LAMPORTS = 5_000n;

const DIFFICULTY_ACCOUNT_DISCRIMINATOR = createHash('sha256')
  .update('account:Difficulty')
  .digest()
  .subarray(0, 8);
export const POW_FAUCET_DIFFICULTY_DISCRIMINATOR_BASE58 = encodeBase58(DIFFICULTY_ACCOUNT_DISCRIMINATOR);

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

export type PowFaucetV2Page = {
  accounts: PowFaucetSpecAccount[];
  paginationKey: string | null;
};

/** Decode one Helius getProgramAccountsV2 base64 page without trusting its payload. */
export function decodePowFaucetV2Page(payload: unknown): PowFaucetV2Page {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Helius getProgramAccountsV2 returned a non-object response.');
  }
  const root = payload as Record<string, unknown>;
  if (root.error && typeof root.error === 'object') {
    const rpcError = root.error as Record<string, unknown>;
    throw new Error(
      'Helius getProgramAccountsV2 RPC error: ' +
      String(rpcError.message ?? JSON.stringify(root.error)),
    );
  }
  if (!root.result || typeof root.result !== 'object') {
    throw new Error('Helius getProgramAccountsV2 response is missing result.');
  }

  const result = root.result as Record<string, unknown>;
  if (!Array.isArray(result.accounts)) {
    throw new Error('Helius getProgramAccountsV2 response is missing the accounts array.');
  }
  const accounts: PowFaucetSpecAccount[] = result.accounts.map((entry, index) => {
    if (!entry || typeof entry !== 'object') {
      throw new Error('Helius getProgramAccountsV2 returned an invalid account at index ' + index + '.');
    }
    const item = entry as Record<string, unknown>;
    if (typeof item.pubkey !== 'string' || !item.account || typeof item.account !== 'object') {
      throw new Error('Helius getProgramAccountsV2 returned incomplete account metadata at index ' + index + '.');
    }
    const account = item.account as Record<string, unknown>;
    if (typeof account.owner !== 'string' || !Array.isArray(account.data)
      || typeof account.data[0] !== 'string' || account.data[1] !== 'base64') {
      throw new Error('Helius getProgramAccountsV2 returned unsupported account data at index ' + index + '.');
    }
    return {
      pubkey: new PublicKey(item.pubkey),
      account: {
        owner: new PublicKey(account.owner),
        data: Buffer.from(account.data[0], 'base64'),
      },
    };
  });

  return {
    accounts,
    paginationKey: typeof result.paginationKey === 'string' && result.paginationKey.length > 0
      ? result.paginationKey
      : null,
  };
}
