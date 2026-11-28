import 'server-only';

import { address, getAddressEncoder, getProgramDerivedAddress } from '@solana/kit';

const ASSOCIATED_TOKEN_PROGRAM_ID = address('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

type AccountInfo = { owner: string; data: [string, string] | string };
type RpcResponse = { result?: { value?: AccountInfo | null }; error?: { message?: string } };

async function getAccountInfo(account: string): Promise<AccountInfo | null> {
  const response = await fetch(process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'welp-referral-check',
      method: 'getAccountInfo',
      params: [account, { encoding: 'base64', commitment: 'confirmed' }],
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error('Solana RPC could not verify the Jupiter referral token account.');
  const payload = await response.json() as RpcResponse;
  if (payload.error) throw new Error(payload.error.message || 'Solana RPC returned a referral-account error.');
  return payload.result?.value ?? null;
}

/**
 * Jupiter can still return an order when the referral ATA for its selected
 * feeMint is missing. Verify the deterministic ATA's mint, token program,
 * referral authority and initialized state before returning a signable order.
 */
export async function verifyJupiterReferralTokenAccount(referralAccount: string, feeMint: string) {
  if (!BASE58.test(referralAccount) || !BASE58.test(feeMint)) {
    return { ready: false as const, reason: 'The referral account or fee mint is not a valid Solana address.' };
  }

  const mintInfo = await getAccountInfo(feeMint);
  if (!mintInfo || ![TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].includes(mintInfo.owner)) {
    return { ready: false as const, reason: 'The selected Jupiter fee mint is not a verified SPL or Token-2022 mint.' };
  }

  const encoder = getAddressEncoder();
  const referral = address(referralAccount);
  const mint = address(feeMint);
  const tokenProgram = address(mintInfo.owner);
  const [referralTokenAccount] = await getProgramDerivedAddress({
    programAddress: ASSOCIATED_TOKEN_PROGRAM_ID,
    seeds: [encoder.encode(referral), encoder.encode(tokenProgram), encoder.encode(mint)],
  });

  const tokenInfo = await getAccountInfo(referralTokenAccount);
  if (!tokenInfo) {
    return {
      ready: false as const,
      referralTokenAccount,
      reason: `No initialized Jupiter referral token account exists for fee mint ${feeMint}. Initialize it with the Jupiter Referral SDK before enabling this route.`,
    };
  }
  if (tokenInfo.owner !== mintInfo.owner) {
    return { ready: false as const, referralTokenAccount, reason: 'The referral token account is owned by an unexpected token program.' };
  }

  const encoded = Array.isArray(tokenInfo.data) ? tokenInfo.data[0] : '';
  if (!encoded) {
    return { ready: false as const, referralTokenAccount, reason: 'The referral token account returned no decodable SPL account data.' };
  }
  const data = Buffer.from(encoded, 'base64');
  const expectedMint = Buffer.from(encoder.encode(mint));
  const expectedAuthority = Buffer.from(encoder.encode(referral));
  if (data.length < 165 || !data.subarray(0, 32).equals(expectedMint) || !data.subarray(32, 64).equals(expectedAuthority)) {
    return { ready: false as const, referralTokenAccount, reason: 'The referral token account mint or authority does not match the selected fee mint and referral account.' };
  }
  if (data[108] !== 1) {
    return { ready: false as const, referralTokenAccount, reason: 'The Jupiter referral token account is not in the initialized state.' };
  }

  return { ready: true as const, referralTokenAccount, feeMint, tokenProgram: mintInfo.owner };
}
