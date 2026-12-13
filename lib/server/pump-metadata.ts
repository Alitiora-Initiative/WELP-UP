import { lookup } from 'node:dns/promises';
import type { IncomingHttpHeaders } from 'node:http';
import { isIP } from 'node:net';
import { request as httpsRequest } from 'node:https';
import { checkServerIdentity } from 'node:tls';

export type PumpTokenMetadataInput = {
  mint: string;
  name: string;
  symbol: string;
  description: string;
  image: string;
  website?: string;
  twitter?: string;
  telegram?: string;
};

export class PumpMetadataError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = 'PumpMetadataError';
    this.status = status;
  }
}

type DownloadedImage = {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  extension: 'png' | 'jpg' | 'webp';
};

type UploadDependencies = {
  jwt?: string;
  fetch?: typeof fetch;
  downloadImage?: (url: string) => Promise<DownloadedImage>;
};

const PINATA_UPLOAD_URL = 'https://uploads.pinata.cloud/v3/files';
const IPFS_GATEWAY = 'https://ipfs.io/ipfs/';
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 3;
const REQUEST_TIMEOUT_MS = 12_000;

function validHttpsUrl(value: string, label: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new PumpMetadataError(`${label} must be a valid HTTPS URL.`, 400);
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    (parsed.port && parsed.port !== '443') ||
    parsed.href.length > 500
  ) {
    throw new PumpMetadataError(`${label} must be a public HTTPS URL on port 443.`, 400);
  }
  return parsed;
}

export function isPublicIpAddress(value: string): boolean {
  const family = isIP(value);
  if (family === 4) {
    const [a, b, c] = value.split('.').map(Number);
    if (![a, b, c].every(Number.isInteger)) return false;
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 0 && (c === 0 || c === 2)) ||
      (a === 192 && b === 88 && c === 99) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113)
    );
  }

  if (family !== 6) return false;
  const address = value.toLowerCase().split('%')[0];
  if (address === '::' || address === '::1') return false;

  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
  if (mapped) return isPublicIpAddress(mapped[1]);

  const first = Number.parseInt(address.split(':')[0] || '0', 16);
  if ((first & 0xe000) !== 0x2000) return false;
  if (
    address.startsWith('2001:db8:') ||
    /^2001:0{0,3}:/.test(address) ||
    address.startsWith('2002:') ||
    address.startsWith('3fff:')
  ) {
    return false;
  }
  return true;
}

async function resolvePublicAddress(hostname: string) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.local') ||
    normalized.endsWith('.internal') ||
    normalized.endsWith('.test')
  ) {
    throw new PumpMetadataError('Token logo host must resolve to a public internet address.', 400);
  }

  if (isIP(normalized)) {
    if (!isPublicIpAddress(normalized)) {
      throw new PumpMetadataError('Private and reserved IP addresses are not allowed for token logos.', 400);
    }
    return { address: normalized, family: isIP(normalized) };
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookup(normalized, { all: true, verbatim: true });
  } catch {
    throw new PumpMetadataError('Token logo host could not be resolved.', 400);
  }
  if (!records.length || records.some((record) => !isPublicIpAddress(record.address))) {
    throw new PumpMetadataError('Token logo host must resolve only to public internet addresses.', 400);
  }
  return records[0];
}

function readContentType(headers: IncomingHttpHeaders) {
  return String(headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
}

async function requestImageAtPublicUrl(url: URL): Promise<{
  status: number;
  location?: string;
  contentType?: string;
  bytes?: Uint8Array;
}> {
  const resolved = await resolvePublicAddress(url.hostname);
  const hostname = resolved.address;
  const tlsHostname = url.hostname.replace(/^\[|\]$/g, '');
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        hostname,
        port: 443,
        method: 'GET',
        path: `${url.pathname}${url.search}`,
        servername: isIP(tlsHostname) ? undefined : tlsHostname,
        rejectUnauthorized: true,
        checkServerIdentity: (_hostname, certificate) => checkServerIdentity(tlsHostname, certificate),
        headers: {
          Host: url.host,
          Accept: 'image/png,image/jpeg,image/webp',
          'User-Agent': 'WELP-UP-LaunchStudio/1.0',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;
        const contentType = readContentType(response.headers);
        if ([301, 302, 303, 307, 308].includes(status)) {
          response.resume();
          resolve({ status, location, contentType });
          return;
        }
        if (status !== 200) {
          response.resume();
          resolve({ status, contentType });
          return;
        }

        const contentLength = Number(response.headers['content-length'] ?? 0);
        if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
          response.destroy(new Error('image_too_large'));
          reject(new PumpMetadataError('Token logo must be 5 MB or smaller.', 400));
          return;
        }

        const chunks: Buffer[] = [];
        let total = 0;
        response.on('data', (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          total += buffer.length;
          if (total > MAX_IMAGE_BYTES) {
            response.destroy(new Error('image_too_large'));
            reject(new PumpMetadataError('Token logo must be 5 MB or smaller.', 400));
            return;
          }
          chunks.push(buffer);
        });
        response.on('end', () => resolve({
          status,
          contentType,
          bytes: new Uint8Array(Buffer.concat(chunks)),
        }));
        response.on('error', (error) => reject(
          error.message === 'image_too_large'
            ? new PumpMetadataError('Token logo must be 5 MB or smaller.', 400)
            : new PumpMetadataError('Could not download the token logo.', 400),
        ));
      },
    );

    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error('timeout')));
    request.on('error', () => reject(new PumpMetadataError('Could not download the token logo from its public HTTPS URL.', 400)));
    request.end();
  });
}

function validateImageBytes(bytes: Uint8Array, mimeType: string): DownloadedImage {
  if (mimeType === 'image/png' &&
      bytes.length >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return { bytes, mimeType, extension: 'png' };
  }
  if (mimeType === 'image/jpeg' &&
      bytes.length >= 3 &&
      bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { bytes, mimeType, extension: 'jpg' };
  }
  if (mimeType === 'image/webp' &&
      bytes.length >= 12 &&
      Buffer.from(bytes.slice(0, 4)).toString('ascii') === 'RIFF' &&
      Buffer.from(bytes.slice(8, 12)).toString('ascii') === 'WEBP') {
    return { bytes, mimeType, extension: 'webp' };
  }
  throw new PumpMetadataError('Token logo must be a valid PNG, JPEG, or WebP image.', 400);
}

export async function downloadPublicTokenImage(sourceUrl: string): Promise<DownloadedImage> {
  let current = validHttpsUrl(sourceUrl, 'Token logo');
  for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects += 1) {
    const response = await requestImageAtPublicUrl(current);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.location || redirects === MAX_REDIRECTS) {
        throw new PumpMetadataError('Token logo redirected too many times or returned an invalid redirect.', 400);
      }
      current = validHttpsUrl(new URL(response.location, current).toString(), 'Token logo redirect');
      continue;
    }
    if (response.status !== 200 || !response.bytes) {
      throw new PumpMetadataError(`Token logo server returned HTTP ${response.status || 'error'}.`, 400);
    }
    return validateImageBytes(response.bytes, response.contentType ?? '');
  }
  throw new PumpMetadataError('Token logo could not be downloaded.', 400);
}

export function buildPumpTokenMetadata(input: PumpTokenMetadataInput) {
  const metadata: Record<string, string | boolean> = {
    name: input.name,
    symbol: input.symbol,
    description: input.description || 'Launched through WELP UP on Solana mainnet.',
    image: validHttpsUrl(input.image, 'Pinned IPFS image').toString(),
    showName: true,
    createdOn: 'https://pump.fun',
  };

  for (const key of ['website', 'twitter', 'telegram'] as const) {
    const value = input[key]?.trim();
    if (value) metadata[key] = validHttpsUrl(value, key === 'twitter' ? 'X profile' : key === 'telegram' ? 'Telegram' : 'Website').toString();
  }

  return metadata;
}

function readCid(payload: unknown): string {
  if (!payload || typeof payload !== 'object') return '';
  const data = (payload as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return '';
  const cid = (data as { cid?: unknown }).cid;
  return typeof cid === 'string' && /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,})$/.test(cid) ? cid : '';
}

function ipfsUri(cid: string) {
  return `${IPFS_GATEWAY}${cid}`;
}

async function pinataUpload(
  file: Blob,
  filename: string,
  jwt: string,
  fetchImpl: typeof fetch,
): Promise<string> {
  const form = new FormData();
  form.append('network', 'public');
  form.append('file', file, filename);

  let response: Response;
  try {
    response = await fetchImpl(PINATA_UPLOAD_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwt}` },
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new PumpMetadataError('Could not reach Pinata to store token assets on IPFS.');
  }

  const responseText = await response.text().catch(() => '');
  let payload: unknown;
  try {
    payload = responseText ? JSON.parse(responseText) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const detail =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error?: unknown }).error)
        : responseText;
    throw new PumpMetadataError(
      `Pinata upload failed (HTTP ${response.status})${detail ? `: ${detail.slice(0, 180)}` : '.'}`,
      502,
    );
  }

  const cid = readCid(payload);
  if (!cid) {
    throw new PumpMetadataError('Pinata accepted the upload but did not return a valid IPFS CID.');
  }
  return cid;
}

/**
 * Pin the image and metadata JSON separately to public IPFS storage.
 * The JWT remains server-side; neither upload credential nor private key is
 * returned to the browser. External logo downloads are HTTPS-only, DNS checked,
 * IP pinned, redirect-limited, and size/type validated to prevent SSRF.
 */
export async function uploadPumpTokenMetadata(
  input: PumpTokenMetadataInput,
  dependencies: UploadDependencies = {},
): Promise<string> {
  const jwt = (dependencies.jwt ?? process.env.PINATA_JWT)?.trim();
  if (!jwt) {
    throw new PumpMetadataError(
      'Pump.fun metadata storage is not configured on WELP UP. Add PINATA_JWT to the Vercel Production environment.',
      503,
    );
  }

  const downloadImage = dependencies.downloadImage ?? downloadPublicTokenImage;
  const fetchImpl = dependencies.fetch ?? fetch;
  const downloaded = await downloadImage(input.image);
  const imageFile = new Blob([Buffer.from(downloaded.bytes)], { type: downloaded.mimeType });
  const imageCid = await pinataUpload(
    imageFile,
    `welp-up-${input.mint}-logo.${downloaded.extension}`,
    jwt,
    fetchImpl,
  );

  const metadata = buildPumpTokenMetadata({ ...input, image: ipfsUri(imageCid) });
  const metadataFile = new Blob([JSON.stringify(metadata)], { type: 'application/json' });
  const metadataCid = await pinataUpload(
    metadataFile,
    `welp-up-${input.mint}.json`,
    jwt,
    fetchImpl,
  );

  const uri = ipfsUri(metadataCid);
  if (new TextEncoder().encode(uri).length > 200) {
    throw new PumpMetadataError('The IPFS metadata URI exceeds Pump.fun’s 200-byte on-chain limit.');
  }
  return uri;
}


export type MeteoraTokenMetadataInput = {
  name: string;
  symbol: string;
  description: string;
  website?: string;
  twitter?: string;
  telegram?: string;
};

export type MeteoraMetadataUploadDependencies = {
  jwt?: string;
  fetch?: typeof fetch;
};

function validMeteoraSocialUrl(value: string, label: string): string {
  const parsed = validHttpsUrl(value, label);
  return parsed.toString();
}

export function buildMeteoraTokenMetadata(
  input: MeteoraTokenMetadataInput,
  imageUri: string,
  mimeType: DownloadedImage['mimeType'],
) {
  const name = input.name.trim();
  const symbol = input.symbol.trim().toUpperCase();
  const description = input.description.trim();
  if (name.length < 2 || name.length > 32) {
    throw new PumpMetadataError('Token name must contain 2–32 characters.', 400);
  }
  if (!/^[A-Z0-9]{2,10}$/.test(symbol)) {
    throw new PumpMetadataError('Token ticker must contain 2–10 uppercase letters or numbers.', 400);
  }
  if (!description || description.length > 500) {
    throw new PumpMetadataError('Token description must contain 1–500 characters.', 400);
  }
  if (!imageUri.startsWith('https://')) {
    throw new PumpMetadataError('Pinned token image URI must be HTTPS.', 400);
  }
  const metadata: Record<string, unknown> = {
    name,
    symbol,
    description,
    image: imageUri,
    external_url: 'https://welpup.fun',
    properties: {
      files: [{ uri: imageUri, type: mimeType }],
      category: 'image',
    },
  };
  if (input.website?.trim()) metadata.website = validMeteoraSocialUrl(input.website.trim(), 'Website');
  if (input.twitter?.trim()) metadata.twitter = validMeteoraSocialUrl(input.twitter.trim(), 'X profile');
  if (input.telegram?.trim()) metadata.telegram = validMeteoraSocialUrl(input.telegram.trim(), 'Telegram');
  return metadata;
}

function validateMeteoraImageDimensions(bytes: Uint8Array, mimeType: string): void {
  const buffer = Buffer.from(bytes);
  let width = 0;
  let height = 0;

  if (mimeType === 'image/png') {
    if (buffer.length < 24 || buffer.toString('ascii', 12, 16) !== 'IHDR') {
      throw new PumpMetadataError('PNG token logos must include a valid IHDR image-dimensions header.', 400);
    }
    width = buffer.readUInt32BE(16);
    height = buffer.readUInt32BE(20);
  } else if (mimeType === 'image/jpeg') {
    let offset = 2;
    while (offset + 4 < buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buffer[offset + 1];
      offset += 2;
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > buffer.length) break;
      const segmentLength = buffer.readUInt16BE(offset);
      if (segmentLength < 2 || offset + segmentLength > buffer.length) break;
      const isStartOfFrame = [
        0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
        0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
      ].includes(marker);
      if (isStartOfFrame) {
        if (segmentLength < 7) break;
        height = buffer.readUInt16BE(offset + 3);
        width = buffer.readUInt16BE(offset + 5);
        break;
      }
      offset += segmentLength;
    }
    if (width === 0 || height === 0) {
      throw new PumpMetadataError('JPEG token logos must include a readable start-of-frame dimensions segment.', 400);
    }
  } else if (mimeType === 'image/webp') {
    if (buffer.length < 25 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
      throw new PumpMetadataError('WebP token logos must include a valid RIFF/WEBP header.', 400);
    }
    const chunk = buffer.toString('ascii', 12, 16);
    if (chunk === 'VP8X') {
      if (buffer.length < 30) throw new PumpMetadataError('WebP extended image header is truncated.', 400);
      width = 1 + buffer.readUIntLE(24, 3);
      height = 1 + buffer.readUIntLE(27, 3);
    } else if (chunk === 'VP8L') {
      if (buffer[20] !== 0x2f) throw new PumpMetadataError('WebP lossless image header is invalid.', 400);
      const b0 = buffer[21];
      const b1 = buffer[22];
      const b2 = buffer[23];
      const b3 = buffer[24];
      width = 1 + (((b1 & 0x3f) << 8) | b0);
      height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
    } else if (chunk === 'VP8 ') {
      if (buffer.length < 30 || buffer[23] !== 0x9d || buffer[24] !== 0x01 || buffer[25] !== 0x2a) {
        throw new PumpMetadataError('WebP lossy frame header is invalid.', 400);
      }
      width = buffer.readUInt16LE(26) & 0x3fff;
      height = buffer.readUInt16LE(28) & 0x3fff;
    } else {
      throw new PumpMetadataError('WebP token logos must use a supported VP8, VP8L or VP8X image frame.', 400);
    }
  } else {
    throw new PumpMetadataError('Token logo must be PNG, JPEG or WebP.', 400);
  }

  if (width < 1 || height < 1 || width > 4096 || height > 4096 || width * height > 16_777_216) {
    throw new PumpMetadataError('Token logo dimensions must be between 1×1 and 4096×4096 pixels (16 megapixels maximum).', 400);
  }
}

/**
 * Pins a browser-uploaded token logo and Metaplex-compatible metadata JSON to
 * public IPFS storage. Only the server sees the Pinata JWT. This path is
 * separate from the Pump.fun metadata adapter and never returns signing data.
 */
export async function uploadMeteoraTokenMetadataFromBytes(
  input: MeteoraTokenMetadataInput,
  imageBytes: Uint8Array,
  mimeType: string,
  dependencies: MeteoraMetadataUploadDependencies = {},
): Promise<{ metadataUri: string; imageUri: string }> {
  const jwt = (dependencies.jwt ?? process.env.PINATA_JWT)?.trim();
  if (!jwt) {
    throw new PumpMetadataError(
      'Meteora metadata storage is not configured. Add PINATA_JWT to the Vercel Production environment.',
      503,
    );
  }
  if (!(imageBytes instanceof Uint8Array) || imageBytes.length === 0 || imageBytes.length > MAX_IMAGE_BYTES) {
    throw new PumpMetadataError('Token logo must be a non-empty image of 5 MB or smaller.', 400);
  }
  const downloaded = validateImageBytes(imageBytes, mimeType);
  validateMeteoraImageDimensions(downloaded.bytes, downloaded.mimeType);
  const imageFile = new Blob([Buffer.from(downloaded.bytes)], { type: downloaded.mimeType });
  const fetchImpl = dependencies.fetch ?? fetch;
  const safeName = input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'token';
  const imageCid = await pinataUpload(
    imageFile,
    `welp-up-meteora-${safeName}-logo.${downloaded.extension}`,
    jwt,
    fetchImpl,
  );
  const imageUri = ipfsUri(imageCid);
  const metadata = buildMeteoraTokenMetadata(input, imageUri, downloaded.mimeType);
  const metadataFile = new Blob([JSON.stringify(metadata)], { type: 'application/json' });
  const metadataCid = await pinataUpload(
    metadataFile,
    `welp-up-meteora-${safeName}.json`,
    jwt,
    fetchImpl,
  );
  const metadataUri = ipfsUri(metadataCid);
  if (new TextEncoder().encode(metadataUri).length > 200) {
    throw new PumpMetadataError('The IPFS metadata URI exceeds the 200-byte Meteora on-chain URI limit.', 400);
  }
  return { metadataUri, imageUri };
}
