/**
 * Protocol fee charged by Metaplex Token Metadata for CreateMetadataAccountV3.
 * This is separate from the DBC pool-creation fee and from refundable metadata rent.
 * The exact transaction quote reconciles this value against the live simulation and
 * fails closed if the upstream protocol fee changes.
 */
export const METAPLEX_TOKEN_METADATA_CREATE_FEE_LAMPORTS = 10_000_000;

export const METAPLEX_TOKEN_METADATA_PROGRAM_ID =
  'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';
