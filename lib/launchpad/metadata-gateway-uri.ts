const CID_PATTERN = /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|[a-zA-Z0-9]{32,128})$/;

const ALLOWED_GATEWAYS = new Set(['gateway.pinata.cloud', 'ipfs.io']);

function isAllowedGateway(hostname: string): boolean {
  return ALLOWED_GATEWAYS.has(hostname.toLowerCase())
    || /^[a-z0-9.-]+\.mypinata\.cloud$/i.test(hostname);
}

/**
 * Resolve the IPFS URI returned by Pinata to an HTTPS gateway URL accepted
 * by Metaplex token metadata and the Meteora pool creation instruction.
 */
export function resolvePublicIpfsMetadataUri(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    throw new Error('Pin the token metadata to IPFS before creating the pool.');
  }

  if (parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash) {
    throw new Error('The token metadata URI contains unsupported URL components.');
  }

  if (parsed.protocol === 'ipfs:') {
    const cid = parsed.hostname;
    if ((parsed.pathname !== '' && parsed.pathname !== '/') || !CID_PATTERN.test(cid)) {
      throw new Error('The pinned metadata IPFS CID is invalid.');
    }
    return 'https://gateway.pinata.cloud/ipfs/' + cid;
  }

  if (parsed.protocol !== 'https:' || !isAllowedGateway(parsed.hostname) || !parsed.pathname.startsWith('/ipfs/')) {
    throw new Error('The token metadata must use a public HTTPS IPFS gateway.');
  }

  return parsed.toString();
}
