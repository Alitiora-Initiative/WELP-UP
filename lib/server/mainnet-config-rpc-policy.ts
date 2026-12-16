import { Buffer } from 'node:buffer';
import {
  ComputeBudgetProgram,
  PublicKey,
  SystemProgram,
  Transaction,
} from '@solana/web3.js';

const MAX_TRANSACTION_BYTES = 1_232;
const MAX_ENCODED_TRANSACTION_LENGTH = 2_000;
const MAX_COMPUTE_UNITS = 1_000_000;
const MAX_MULTIPLE_ACCOUNT_READS = 16;
const CREATE_CONFIG2_DISCRIMINATOR = Buffer.from([
  9, 202, 24, 203, 143, 212, 252, 81,
]);
const WRAPPED_SOL_MINT = 'So11111111111111111111111111111111111111112';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validatePartnerBalance(params: unknown[], partnerFeeClaimer: string): string | null {
  return params[0] === partnerFeeClaimer
    ? null
    : 'This RPC route only serves the configured WELP partner wallet balance.';
}

function validateBoundedMultipleAccountRead(params: unknown[]): string | null {
  const addresses = params[0];
  if (
    !Array.isArray(addresses)
    || addresses.length < 1
    || addresses.length > MAX_MULTIPLE_ACCOUNT_READS
    || addresses.some((address) => typeof address !== 'string')
  ) {
    return 'Multiple-account reads are limited to 1–16 explicitly supplied Solana public keys.';
  }

  try {
    const parsed = addresses.map((address) => new PublicKey(address as string).toBase58());
    if (new Set(parsed).size !== parsed.length) {
      return 'Multiple-account reads must not contain duplicate public keys.';
    }
  } catch {
    return 'Multiple-account reads contain an invalid Solana public key.';
  }

  const options = params[1];
  if (options === undefined) return null;
  if (!isObject(options)) return 'Multiple-account read options must be a JSON object.';
  if (
    options.encoding !== undefined
    && options.encoding !== 'base64'
  ) {
    return 'Multiple-account reads support base64 encoding only.';
  }
  if (
    options.commitment !== undefined
    && !['processed', 'confirmed', 'finalized'].includes(String(options.commitment))
  ) {
    return 'Multiple-account reads require a supported Solana commitment.';
  }
  if (options.dataSlice !== undefined) {
    if (!isObject(options.dataSlice)) return 'The multiple-account data slice is invalid.';
    const { offset, length } = options.dataSlice;
    if (
      !Number.isSafeInteger(offset)
      || Number(offset) < 0
      || !Number.isSafeInteger(length)
      || Number(length) < 0
      || Number(length) > 1_024
    ) {
      return 'Multiple-account data slices are limited to 1,024 bytes with a non-negative offset.';
    }
  }
  return null;
}

function validatePartnerPoolConfigQuery(
  params: unknown[],
  partnerFeeClaimer: string,
  dbcProgramId: string,
): string | null {
  if (params[0] !== dbcProgramId || !isObject(params[1])) {
    return 'Program-account reads are restricted to WELP-owned Meteora PoolConfigs.';
  }

  const options = params[1];
  const filters = options.filters;
  if (!Array.isArray(filters) || (filters.length !== 2 && filters.length !== 3)) {
    return 'The PoolConfig query must include account size, WELP partner fee-claimer and, when supplied, the WSOL quote-mint filter.';
  }
  if (options.encoding !== undefined && options.encoding !== 'base64') {
    return 'PoolConfig program-account reads support base64 encoding only.';
  }
  if (
    options.commitment !== undefined
    && !['processed', 'confirmed', 'finalized'].includes(String(options.commitment))
  ) {
    return 'PoolConfig program-account reads require a supported Solana commitment.';
  }
  if (options.dataSlice !== undefined) {
    return 'PoolConfig discovery must return the complete account data for independent field verification.';
  }

  let hasAccountSize = false;
  let hasPartnerFeeClaimer = false;
  let hasWsolQuoteMint = false;
  for (const filter of filters) {
    if (!isObject(filter)) return 'The PoolConfig query contains an unsupported filter.';
    if (Number.isSafeInteger(filter.dataSize) && Number(filter.dataSize) === 1048) {
      if (hasAccountSize) return 'The PoolConfig query contains a duplicate account-size filter.';
      hasAccountSize = true;
      continue;
    }
    if (isObject(filter.memcmp)) {
      if (
        filter.memcmp.offset === 40
        && filter.memcmp.bytes === partnerFeeClaimer
        && !hasPartnerFeeClaimer
      ) {
        hasPartnerFeeClaimer = true;
        continue;
      }
      if (
        filter.memcmp.offset === 8
        && filter.memcmp.bytes === 'So11111111111111111111111111111111111111112'
        && !hasWsolQuoteMint
      ) {
        hasWsolQuoteMint = true;
        continue;
      }
    }
    return 'The PoolConfig query contains an unsupported, duplicate or incorrect filter.';
  }

  return hasAccountSize && hasPartnerFeeClaimer && (filters.length === 2 || hasWsolQuoteMint)
    ? null
    : 'The PoolConfig query must be pinned to the WELP fee-claimer and, when present, the WSOL quote mint.';
}

function validateConfigCreationTransaction(
  method: 'simulateTransaction' | 'sendTransaction',
  params: unknown[],
  partnerFeeClaimer: string,
  dbcProgramId: string,
): string | null {
  const encoded = params[0];
  if (
    typeof encoded !== 'string'
    || encoded.length > MAX_ENCODED_TRANSACTION_LENGTH
    || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)
  ) {
    return 'Only a bounded base64 Meteora PoolConfig transaction is accepted.';
  }

  let transaction: Transaction;
  try {
    const bytes = Buffer.from(encoded, 'base64');
    if (
      bytes.length === 0
      || bytes.length > MAX_TRANSACTION_BYTES
      || bytes.toString('base64') !== encoded
    ) {
      return 'The serialized Solana transaction has an invalid size or encoding.';
    }
    transaction = Transaction.from(bytes);
  } catch {
    return 'The PoolConfig transaction could not be decoded.';
  }

  try {
    const payer = new PublicKey(partnerFeeClaimer);
    const dbcProgram = new PublicKey(dbcProgramId);
    const eventAuthority = PublicKey.findProgramAddressSync(
      [Buffer.from('__event_authority')],
      dbcProgram,
    )[0];

    if (!transaction.feePayer?.equals(payer)) {
      return 'The transaction fee payer must be the configured WELP partner wallet.';
    }

    // This endpoint is only for the precise transaction produced by
    // Meteora PartnerService.createConfig2. No pool creation, swap, claim,
    // migration, arbitrary CPI, or extra instruction is allowed.
    if (transaction.instructions.length !== 2) {
      return 'Only the reviewed compute-limit and single create_config2 instruction are accepted.';
    }

    const computeLimitInstruction = transaction.instructions[0];
    if (
      !computeLimitInstruction.programId.equals(ComputeBudgetProgram.programId)
      || computeLimitInstruction.keys.length !== 0
      || computeLimitInstruction.data.length !== 5
      || computeLimitInstruction.data[0] !== 2
      || computeLimitInstruction.data.readUInt32LE(1) !== MAX_COMPUTE_UNITS
    ) {
      return 'The transaction must use only WELP’s fixed 1,000,000-unit compute limit; priority fees and other compute instructions are rejected.';
    }

    const createConfigInstruction = transaction.instructions[1];
    const discriminator = createConfigInstruction.data.subarray(0, 8);
    if (
      !createConfigInstruction.programId.equals(dbcProgram)
      || !discriminator.equals(CREATE_CONFIG2_DISCRIMINATOR)
    ) {
      return 'The only accepted Meteora instruction is create_config2.';
    }

    const keys = createConfigInstruction.keys;
    if (keys.length !== 8) {
      return 'The create_config2 instruction must contain exactly the eight reviewed Meteora accounts.';
    }

    // Solana message compilation merges privileges for duplicate public keys.
    // The partner address occurs as fee claimer, leftover receiver and payer,
    // so the parsed transaction reports the payer's signer/writable flags for
    // all three appearances. Validate its address at each position and check
    // flags only where the account is not a duplicate alias.
    const expectedAccounts = [
      { key: keys[0]?.pubkey, address: null, writable: true, signer: true },
      { key: keys[1]?.pubkey, address: payer, writable: null, signer: null },
      { key: keys[2]?.pubkey, address: payer, writable: null, signer: null },
      { key: keys[3]?.pubkey, address: new PublicKey(WRAPPED_SOL_MINT), writable: false, signer: false },
      { key: keys[4]?.pubkey, address: payer, writable: true, signer: true },
      { key: keys[5]?.pubkey, address: SystemProgram.programId, writable: false, signer: false },
      { key: keys[6]?.pubkey, address: eventAuthority, writable: false, signer: false },
      { key: keys[7]?.pubkey, address: dbcProgram, writable: false, signer: false },
    ];

    for (const [index, expected] of expectedAccounts.entries()) {
      const actual = keys[index];
      if (
        !actual
        || (expected.address !== null && !actual.pubkey.equals(expected.address))
        || (expected.writable !== null && actual.isWritable !== expected.writable)
        || (expected.signer !== null && actual.isSigner !== expected.signer)
      ) {
        return 'The create_config2 account list or permissions do not match the reviewed WELP partner configuration.';
      }
    }

    const configAccount = keys[0].pubkey;
    if (configAccount.equals(payer)) {
      return 'The ephemeral PoolConfig account must be distinct from the partner wallet.';
    }

    const requiredSigners = transaction.compileMessage().accountKeys
      .slice(0, transaction.compileMessage().header.numRequiredSignatures);
    if (
      requiredSigners.length !== 2
      || !requiredSigners.some((key) => key.equals(payer))
      || !requiredSigners.some((key) => key.equals(configAccount))
    ) {
      return 'The transaction must require only the configured partner wallet and the temporary PoolConfig account to sign.';
    }

    if (method === 'sendTransaction') {
      const configSignature = transaction.signatures.find(
        (entry) => entry.publicKey.equals(configAccount),
      )?.signature;
      if (!configSignature) {
        return 'The temporary PoolConfig signature is missing; nothing was submitted.';
      }
      const partnerSignature = transaction.signatures.find(
        (entry) => entry.publicKey.equals(payer),
      )?.signature;
      if (!partnerSignature) {
        return 'The configured partner wallet signature is missing; nothing was submitted.';
      }
      // Use the pinned web3.js transaction verifier for both required signers.
      // It validates the signatures against the exact serialized message.
      if (!transaction.verifySignatures(true)) {
        return 'One or more required PoolConfig transaction signatures are invalid; nothing was broadcast.';
      }
      const options = params[1];
      if (options !== undefined && options !== null && !isObject(options)) {
        return 'PoolConfig submission options must be a JSON object when supplied.';
      }
      if (isObject(options)) {
        if (
          options.skipPreflight === true
          || (options.encoding !== undefined && options.encoding !== 'base64')
          || (options.maxRetries !== undefined && (
            !Number.isSafeInteger(options.maxRetries)
            || Number(options.maxRetries) < 0
            || Number(options.maxRetries) > 3
          ))
          || (options.preflightCommitment !== undefined
            && !['processed', 'confirmed', 'finalized'].includes(String(options.preflightCommitment)))
        ) {
          return 'PoolConfig submission must keep preflight enabled, use base64 encoding and never exceed three retries.';
        }
      }
    }
  } catch {
    return 'The PoolConfig transaction failed structural validation.';
  }

  return null;
}

/**
 * Wallet Standard signAndSendTransaction does not expose the JSON-RPC
 * encoding option. After the request has passed the strict policy above,
 * pin the upstream Solana RPC encoding to base64 here. Never forward an
 * explicit non-base64 encoding.
 */
export function normalizeValidatedMainnetConfigRpcParams(
  method: string,
  params: unknown[],
): unknown[] {
  if (method !== 'sendTransaction') return params;
  const options = isObject(params[1]) ? params[1] : {};
  return [params[0], {
    ...options,
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: options.preflightCommitment ?? 'confirmed',
    maxRetries: options.maxRetries ?? 3,
  }];
}

/**
 * Apply the narrow allowlist for WELP's partner-only Mainnet PoolConfig RPC.
 * The transaction path intentionally relays only the exact SDK-generated
 * create_config2 operation; it is not a general-purpose signed-transaction
 * forwarder.
 */
export function validateMainnetConfigRpcRequest(
  method: string,
  params: unknown[],
  partnerFeeClaimer: string,
  dbcProgramId: string,
): string | null {
  if (method === 'getBalance') {
    return validatePartnerBalance(params, partnerFeeClaimer);
  }
  if (method === 'getProgramAccounts') {
    return validatePartnerPoolConfigQuery(params, partnerFeeClaimer, dbcProgramId);
  }
  if (method === 'getMultipleAccounts') {
    return validateBoundedMultipleAccountRead(params);
  }
  if (method === 'simulateTransaction' || method === 'sendTransaction') {
    return validateConfigCreationTransaction(
      method,
      params,
      partnerFeeClaimer,
      dbcProgramId,
    );
  }
  return null;
}
