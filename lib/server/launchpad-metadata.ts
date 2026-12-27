const PINATA_UPLOAD_URL = 'https://uploads.pinata.cloud/v3/files';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_SIGNED_UPLOAD_OVERHEAD_BYTES = 64 * 1024;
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

function imageSignatureMatches(header: Uint8Array, mimeType: string): boolean {
  const png = mimeType === 'image/png'
    && header.length >= 8
    && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => header[index] === value);
  const jpeg = mimeType === 'image/jpeg'
    && header.length >= 3
    && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const webp = mimeType === 'image/webp'
    && header.length >= 12
    && String.fromCharCode(...header.slice(0, 4)) === 'RIFF'
    && String.fromCharCode(...header.slice(8, 12)) === 'WEBP';
  const gif = mimeType === 'image/gif'
    && header.length >= 6
    && ['GIF87a', 'GIF89a'].includes(String.fromCharCode(...header.slice(0, 6)));
  return png || jpeg || webp || gif;
}

export function validateLaunchpadImageHeader(
  header: Uint8Array,
  mimeType: string,
  totalBytes: number,
): void {
  if (!IMAGE_TYPES.has(mimeType)) {
    throw new LaunchpadMetadataError('Logo must be PNG, JPG, WEBP or GIF.');
  }
  if (!Number.isInteger(totalBytes) || totalBytes <= 0 || totalBytes > MAX_IMAGE_BYTES) {
    throw new LaunchpadMetadataError('Logo must be larger than 0 bytes and no larger than 5 MB.');
  }
  if (!imageSignatureMatches(header, mimeType)) {
    throw new LaunchpadMetadataError('Logo content does not match its PNG, JPG, WEBP or GIF file type.');
  }
}

export function validateLaunchpadImage(bytes: Uint8Array, mimeType: string): void {
  validateLaunchpadImageHeader(bytes.slice(0, 16), mimeType, bytes.length);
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


function validCid(value: string): boolean {
  return /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})$/.test(value);
}

async function pinataRequest(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  failureLabel: string,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      ...init,
      cache: 'no-store',
      signal: init.signal ?? AbortSignal.timeout(20_000),
    });
  } catch {
    throw new LaunchpadMetadataError('Pinata could not be reached to ' + failureLabel + '.', 502);
  }
  const body = await response.text().catch(() => '');
  let payload: unknown = null;
  try {
    payload = body ? JSON.parse(body) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new LaunchpadMetadataError('Pinata ' + failureLabel + ' failed with HTTP ' + response.status + '.', 502);
  }
  return payload;
}

export async function createLaunchpadImageUploadUrl(
  input: LaunchpadMetadataInput,
  mimeType: string,
  totalBytes: number,
  header: Uint8Array,
  dependencies: { jwt?: string; fetch?: typeof fetch } = {},
): Promise<{ uploadUrl: string; expiresInSeconds: number }> {
  validateLaunchpadImageHeader(header, mimeType, totalBytes);
  buildLaunchpadTokenMetadata(input, 'ipfs://bafybeigdyrzt', mimeType);

  const jwt = (dependencies.jwt ?? process.env.PINATA_JWT)?.trim();
  if (!jwt) {
    throw new LaunchpadMetadataError('PINATA_JWT is not configured in the existing Vercel environment.', 503);
  }

  const extension = mimeType === 'image/jpeg' ? 'jpg'
    : mimeType === 'image/png' ? 'png'
      : mimeType === 'image/webp' ? 'webp' : 'gif';
  const filename = 'welpup-token-image.' + extension;
  const expiresInSeconds = 300;
  // The browser sends multipart/form-data; leave a small bounded allowance for its envelope.
  // The actual image remains independently validated against the 5 MB limit above.
  const maxSignedUploadBytes = totalBytes + MAX_SIGNED_UPLOAD_OVERHEAD_BYTES;
  const fetchImpl = dependencies.fetch ?? fetch;
  const payload = await pinataRequest('https://uploads.pinata.cloud/v3/files/sign', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + jwt,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      date: Math.floor(Date.now() / 1000),
      expires: expiresInSeconds,
      filename,
      network: 'public',
      max_file_size: maxSignedUploadBytes,
      allow_mime_types: [mimeType],
    }),
  }, fetchImpl, 'create a signed image-upload URL');

  const signedUrl = payload && typeof payload === 'object'
    ? (payload as { data?: unknown }).data
    : null;
  if (typeof signedUrl !== 'string') {
    throw new LaunchpadMetadataError('Pinata did not return a signed upload URL.', 502);
  }

  let parsed: URL;
  try {
    parsed = new URL(signedUrl);
  } catch {
    throw new LaunchpadMetadataError('Pinata returned an invalid signed upload URL.', 502);
  }
  if (
    parsed.protocol !== 'https:'
    || parsed.hostname !== 'uploads.pinata.cloud'
    || !(parsed.pathname === '/v3/files' || parsed.pathname.startsWith('/v3/files/'))
  ) {
    throw new LaunchpadMetadataError('Pinata returned a signed URL outside the approved upload origin.', 502);
  }

  return { uploadUrl: parsed.toString(), expiresInSeconds };
}

export async function pinLaunchpadMetadataJson(
  input: LaunchpadMetadataInput,
  imageCid: string,
  mimeType: string,
  dependencies: { jwt?: string; fetch?: typeof fetch } = {},
): Promise<{ imageUri: string; metadataUri: string }> {
  if (!validCid(imageCid)) {
    throw new LaunchpadMetadataError('The image upload did not return a valid IPFS content identifier.', 400);
  }
  if (!IMAGE_TYPES.has(mimeType)) {
    throw new LaunchpadMetadataError('Logo must be PNG, JPG, WEBP or GIF.');
  }

  const jwt = (dependencies.jwt ?? process.env.PINATA_JWT)?.trim();
  if (!jwt) {
    throw new LaunchpadMetadataError('PINATA_JWT is not configured in the existing Vercel environment.', 503);
  }

  const imageUri = 'ipfs://' + imageCid;
  const metadata = buildLaunchpadTokenMetadata(input, imageUri, mimeType);
  const metadataBlob = new Blob([JSON.stringify(metadata)], { type: 'application/json' });
  const fetchImpl = dependencies.fetch ?? fetch;
  const metadataCid = await pinFile(metadataBlob, 'welpup-token-metadata.json', jwt, fetchImpl);
  const metadataUri = 'ipfs://' + metadataCid;
  if (new TextEncoder().encode(metadataUri).length > 200) {
    throw new LaunchpadMetadataError('The metadata URI exceeds the 200-byte Metaplex token-metadata limit.', 400);
  }
  return { imageUri, metadataUri };
}
