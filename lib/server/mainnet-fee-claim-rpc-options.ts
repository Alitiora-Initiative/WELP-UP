type JsonRpcOptions = Record<string, unknown>;

type NormalizedFeeClaimRpcRequest =
  | { ok: true; params: unknown[] }
  | { ok: false; error: string };

function isObject(value: unknown): value is JsonRpcOptions {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validCommitment(value: unknown): boolean {
  return value === undefined || value === 'confirmed';
}

/**
 * Validate claim RPC options and restore JSON-RPC defaults that web3.js may
 * omit when serializing false/default values. In particular, skipPreflight
 * defaults to false; the relay must still send that explicit safe value
 * upstream rather than rejecting the signed transaction.
 */
export function validateAndNormalizeMainnetFeeClaimRpcRequest(
  method: string,
  params: unknown[],
): NormalizedFeeClaimRpcRequest {
  if (params.length !== 2 || !isObject(params[1])) {
    return {
      ok: false,
      error: 'A WELP fee-claim transaction and reviewed options are required.',
    };
  }

  const options = params[1];
  const isSimulation = method === 'simulateTransaction';
  if (
    (method !== 'simulateTransaction' && method !== 'sendTransaction')
    || options.encoding !== 'base64'
    || !validCommitment(isSimulation ? options.commitment : options.preflightCommitment)
  ) {
    return {
      ok: false,
      error: 'Fee-claim RPC requests must use base64 encoding and confirmed commitment.',
    };
  }

  if (isSimulation) {
    if (
      Object.keys(options).some((key) => ![
        'encoding', 'commitment', 'sigVerify', 'replaceRecentBlockhash', 'minContextSlot', 'accounts',
      ].includes(key))
      || (options.sigVerify !== undefined && options.sigVerify !== false)
      || (options.replaceRecentBlockhash !== undefined && options.replaceRecentBlockhash !== false)
      || (options.minContextSlot !== undefined
        && (!Number.isSafeInteger(options.minContextSlot) || Number(options.minContextSlot) < 0))
    ) {
      return {
        ok: false,
        error: 'Only unsigned, non-signature-verifying fee-claim simulations are supported.',
      };
    }
    if (options.accounts !== undefined) {
      if (
        !isObject(options.accounts)
        || options.accounts.encoding !== 'base64'
        || !Array.isArray(options.accounts.addresses)
        || options.accounts.addresses.length < 1
        || options.accounts.addresses.length > 100
        || options.accounts.addresses.some((address) => typeof address !== 'string')
      ) {
        return {
          ok: false,
          error: 'Simulation post-state reads must request 1–100 base64 account addresses.',
        };
      }
    }
    return { ok: true, params };
  }

  if (
    Object.keys(options).some((key) => ![
      'encoding', 'skipPreflight', 'preflightCommitment', 'maxRetries', 'minContextSlot',
    ].includes(key))
    // Connection.sendRawTransaction may omit skipPreflight when false because
    // false is the Solana JSON-RPC default. Accept only omission or explicit
    // false; reject true and every non-boolean value.
    || (options.skipPreflight !== undefined && options.skipPreflight !== false)
    || (options.maxRetries !== undefined && (
      !Number.isSafeInteger(options.maxRetries)
      || Number(options.maxRetries) < 0
      || Number(options.maxRetries) > 3
    ))
    || (options.minContextSlot !== undefined
      && (!Number.isSafeInteger(options.minContextSlot) || Number(options.minContextSlot) < 0))
  ) {
    return {
      ok: false,
      error: 'Claim broadcast must use confirmed preflight, skipPreflight=false and at most three RPC retries.',
    };
  }

  // Make the safe defaults explicit at the trust boundary. This ensures the
  // upstream RPC receives preflight enabled, confirmed commitment and no more
  // than three retries even when web3.js omitted false/default JSON fields.
  const normalizedOptions: JsonRpcOptions = {
    ...options,
    encoding: 'base64',
    skipPreflight: false,
    preflightCommitment: 'confirmed',
    maxRetries: options.maxRetries === undefined ? 3 : options.maxRetries,
  };
  return {
    ok: true,
    params: [params[0], normalizedOptions],
  };
}
