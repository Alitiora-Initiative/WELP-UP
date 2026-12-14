type RecordLike = Record<string, unknown>;

function asRecord(value: unknown): RecordLike | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as RecordLike
    : null;
}

function hasBase58Signature(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(value);
}

function hasSuccessfulLifecycle(transactions: RecordLike, tier: 'blitz' | 'titan'): boolean {
  const keys = tier === 'blitz'
    ? ['createPoolAndFirstBuy', 'followUpBuy', 'sell', 'partnerFeeClaim', 'creatorFeeClaim']
    : ['titanCreatePoolAndFirstBuy', 'titanFollowUpBuy', 'titanSell', 'titanPartnerFeeClaim', 'titanCreatorFeeClaim'];
  return keys.every((key) => hasBase58Signature(transactions[key]));
}

export type CertifiedPoolIdentity = {
  tier: 'blitz' | 'titan';
  configAddress: string;
  poolAddress: string;
  baseMint: string;
};

/**
 * Returns human-readable labels only for a pool whose exact Devnet config,
 * pool and mint are present in a passed certification with lifecycle receipts.
 * It deliberately returns null for Mainnet or any partial/mismatched evidence.
 */
export function getDevnetCertifiedTokenMetadata(
  cluster: 'devnet' | 'mainnet-beta',
  certifications: readonly unknown[],
  identity: CertifiedPoolIdentity,
): { name: string; symbol: string } | null {
  if (cluster !== 'devnet') return null;

  for (const value of certifications) {
    const certification = asRecord(value);
    if (
      !certification
      || certification.status !== 'passed'
      || certification.network !== 'devnet'
      || certification.migrationSubmitted !== false
    ) continue;

    const transactions = asRecord(certification.transactions);
    if (!transactions || !hasSuccessfulLifecycle(transactions, identity.tier)) continue;

    const configAddress = identity.tier === 'blitz'
      ? certification.poolConfigAddress
      : certification.titanPoolConfigAddress;
    const poolAddress = identity.tier === 'blitz'
      ? certification.poolAddress
      : certification.titanPoolAddress;
    const token = asRecord(identity.tier === 'blitz'
      ? certification.token
      : certification.titanToken);

    if (
      configAddress !== identity.configAddress
      || poolAddress !== identity.poolAddress
      || !token
      || token.mint !== identity.baseMint
      || typeof token.name !== 'string'
      || !token.name.trim()
      || typeof token.symbol !== 'string'
      || !token.symbol.trim()
    ) continue;

    return {
      name: token.name.trim().slice(0, 80),
      symbol: token.symbol.trim().slice(0, 20),
    };
  }

  return null;
}
