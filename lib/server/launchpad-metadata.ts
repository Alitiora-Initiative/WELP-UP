const PINATA_UPLOAD_URL = 'https://uploads.pinata.cloud/v3/files';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export type LaunchpadMetadataInput = {
  name: string;
  symbol: string;
  description: string;
  twitter?: string;
  telegram?: string;
  website?: string;
};

export class LaunchpadMetadataError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = 'LaunchpadMetadataError';
    this.status = status;
  }
}

export function validateLaunchpadImage(bytes: Uint8Array, mimeType: string): void {
  if (!IMAGE_TYPES.has(mimeType)) {
    throw new LaunchpadMetadataError('Logo must be PNG, JPG, WEBP or GIF.');
  }
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
    throw new LaunchpadMetadataError('Logo must be larger than 0 bytes and no larger than 5 MB.');
  }

  const png = mimeType === 'image/png'
    && bytes.length >= 8
    && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
  const jpeg = mimeType === 'image/jpeg'
    && bytes.length >= 3
    && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp = mimeType === 'image/webp'
    && bytes.length >= 12
    && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  const gif = mimeType === 'image/gif'
    && bytes.length >= 6
    && ['GIF87a', 'GIF89a'].includes(String.fromCharCode(...bytes.slice(0, 6)));

  if (!png && !jpeg && !webp && !gif) {
    throw new LaunchpadMetadataError('Logo content does not match its PNG, JPG, WEBP or GIF file type.');
  }
}

function validateSocialUrl(value: string | undefined, label: string): string | undefined {
  const candidate = value?.trim();
  if (!candidate) return undefined;
  if (candidate.length > 200) throw new LaunchpadMetadataError(label + ' URL must be 200 characters or fewer.');
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new LaunchpadMetadataError(label + ' must be a valid HTTPS URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.href.length > 200) {
    throw new LaunchpadMetadataError(label + ' must be a public HTTPS URL without credentials.');
  }
  return url.toString();
}

export function buildLaunchpadTokenMetadata(input: LaunchpadMetadataInput, imageUri: string, mimeType: string) {
  const name = input.name.trim();
  const symbol = input.symbol.trim().toUpperCase();
  const description = input.description.trim();

  if (new TextEncoder().encode(name).length < 1 || new TextEncoder().encode(name).length > 32) {
    throw new LaunchpadMetadataError('Token name must contain 1–32 UTF-8 bytes.');
  }
  if (!/^[A-Z0-9]{1,10}$/.test(symbol)) {
    throw new LaunchpadMetadataError('Ticker must contain 1–10 uppercase letters or numbers.');
  }
  if (!description || description.length > 500) {
    throw new LaunchpadMetadataError('Description must contain 1–500 characters.');
  }
  if (!imageUri.startsWith('ipfs://')) {
    throw new LaunchpadMetadataError('Pinned token image must use an IPFS URI.', 502);
  }

  const website = validateSocialUrl(input.website, 'Website');
  const twitter = validateSocialUrl(input.twitter, 'X');
  const telegram = validateSocialUrl(input.telegram, 'Telegram');

  const metadata: Record<string, unknown> = {
    name,
    symbol,
    description,
    image: imageUri,
    external_url: website ?? 'https://welpup.fun',
    properties: {
      category: 'image',
      files: [{ uri: imageUri, type: mimeType }],
    },
  };
  const extensions: Record<string, string> = {};
  if (website) extensions.website = website;
  if (twitter) extensions.twitter = twitter;
  if (telegram) extensions.telegram = telegram;
  if (Object.keys(extensions).length) metadata.extensions = extensions;
  return metadata;
}

function cidFromPayload(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return '';
  const cid = (data as { cid?: unknown }).cid;
  return typeof cid === 'string' && /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})$/.test(cid) ? cid : '';
}

async function pinFile(file: Blob, filename: string, jwt: string, fetchImpl: typeof fetch): Promise<string> {
  const form = new FormData();
  form.append('network', 'public');
  form.append('file', file, filename);

  let response: Response;
  try {
    response = await fetchImpl(PINATA_UPLOAD_URL, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + jwt },
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new LaunchpadMetadataError('Pinata could not be reached to pin launch metadata.', 502);
  }
  const body = await response.text().catch(() => '');
  let payload: unknown = null;
  try {
    payload = body ? JSON.parse(body) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new LaunchpadMetadataError('Pinata upload failed with HTTP ' + response.status + '.', 502);
  }
  const cid = cidFromPayload(payload);
  if (!cid) throw new LaunchpadMetadataError('Pinata did not return a valid IPFS content identifier.', 502);
  return cid;
}

export async function uploadLaunchpadMetadata(
  input: LaunchpadMetadataInput,
  imageBytes: Uint8Array,
  mimeType: string,
  dependencies: { jwt?: string; fetch?: typeof fetch } = {},
): Promise<{ imageUri: string; metadataUri: string }> {
  validateLaunchpadImage(imageBytes, mimeType);
  const jwt = (dependencies.jwt ?? process.env.PINATA_JWT)?.trim();
  if (!jwt) {
    throw new LaunchpadMetadataError('PINATA_JWT is not configured in the existing Vercel environment.', 503);
  }

  const extension = mimeType === 'image/jpeg' ? 'jpg'
    : mimeType === 'image/png' ? 'png'
      : mimeType === 'image/webp' ? 'webp' : 'gif';
  const fetchImpl = dependencies.fetch ?? fetch;
  const imageCopy = new Uint8Array(imageBytes.length);
  imageCopy.set(imageBytes);
  const imageBlob = new Blob([imageCopy.buffer], { type: mimeType });
  const imageCid = await pinFile(imageBlob, 'welpup-token-image.' + extension, jwt, fetchImpl);
  const imageUri = 'ipfs://' + imageCid;
  const metadata = buildLaunchpadTokenMetadata(input, imageUri, mimeType);
  const metadataBlob = new Blob([JSON.stringify(metadata)], { type: 'application/json' });
  const metadataCid = await pinFile(metadataBlob, 'welpup-token-metadata.json', jwt, fetchImpl);
  const metadataUri = 'ipfs://' + metadataCid;

  if (new TextEncoder().encode(metadataUri).length > 200) {
    throw new LaunchpadMetadataError('The metadata URI exceeds the 200-byte Metaplex token-metadata limit.', 400);
  }
  return { imageUri, metadataUri };
}
