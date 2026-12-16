import { NextRequest, NextResponse } from 'next/server';
import {
  createLaunchpadImageUploadUrl,
  LaunchpadMetadataError,
  pinLaunchpadMetadataJson,
  uploadLaunchpadMetadata,
  type LaunchpadMetadataInput,
} from '@/lib/server/launchpad-metadata';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BODY_BYTES = MAX_IMAGE_BYTES + 64 * 1024;
const REQUEST_WINDOW_MS = 10 * 60 * 1_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_RATE_LIMIT_ENTRIES = 2_048;

type RateLimitEntry = { startedAt: number; count: number };
const requestWindows = new Map<string, RateLimitEntry>();

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    return new URL(origin).origin === request.nextUrl.origin;
  } catch {
    return false;
  }
}

function checkRateLimit(request: NextRequest): boolean {
  // Vercel supplies x-real-ip. The in-memory limit is best-effort per instance;
  // the signed upload URL still has a strict size/MIME limit at Pinata.
  const clientKey = request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',').pop()?.trim()
    || 'unknown';
  const now = Date.now();
  for (const [key, entry] of requestWindows) {
    if (now - entry.startedAt >= REQUEST_WINDOW_MS) requestWindows.delete(key);
  }
  let current = requestWindows.get(clientKey);
  if (!current || now - current.startedAt >= REQUEST_WINDOW_MS) {
    if (requestWindows.size >= MAX_RATE_LIMIT_ENTRIES) {
      const oldestKey = requestWindows.keys().next().value;
      if (oldestKey) requestWindows.delete(oldestKey);
    }
    current = { startedAt: now, count: 0 };
    requestWindows.set(clientKey, current);
  }
  current.count += 1;
  return current.count <= MAX_REQUESTS_PER_WINDOW;
}

function textValue(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function metadataInput(payload: Record<string, unknown>): LaunchpadMetadataInput {
  return {
    name: textValue(payload.name, 128),
    symbol: textValue(payload.symbol, 32),
    description: textValue(payload.description, 2_000),
    twitter: textValue(payload.twitter, 512),
    telegram: textValue(payload.telegram, 512),
    website: textValue(payload.website, 512),
  };
}

function fromHex(value: unknown): Uint8Array | null {
  if (typeof value !== 'string' || value.length < 12 || value.length > 32 || value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) {
    return null;
  }
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

function errorResponse(error: unknown) {
  const status = error instanceof LaunchpadMetadataError ? error.status : 502;
  const message = error instanceof Error ? error.message : 'Token metadata could not be pinned.';
  return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
}

async function handleJsonAction(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return NextResponse.json({ error: 'A JSON launch metadata payload is required.' }, { status: 400 });
    }
    payload = value as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'The launch metadata JSON is invalid.' }, { status: 400 });
  }

  const action = textValue(payload.action, 32);
  const input = metadataInput(payload);
  try {
    if (action === 'sign-image') {
      const imageSize = Number(payload.imageSize);
      const mimeType = textValue(payload.imageMimeType, 64);
      const header = fromHex(payload.imageHeaderHex);
      if (!header) {
        return NextResponse.json({ error: 'The image header is missing or malformed.' }, { status: 400 });
      }
      const signed = await createLaunchpadImageUploadUrl(input, mimeType, imageSize, header);
      return NextResponse.json({
        state: 'upload_authorized',
        ...signed,
      }, { headers: { 'Cache-Control': 'no-store' } });
    }

    if (action === 'complete') {
      const imageCid = textValue(payload.imageCid, 128);
      const mimeType = textValue(payload.imageMimeType, 64);
      const result = await pinLaunchpadMetadataJson(input, imageCid, mimeType);
      return NextResponse.json({
        state: 'pinned',
        ...result,
      }, { headers: { 'Cache-Control': 'no-store' } });
    }

    return NextResponse.json({ error: 'Unsupported upload action.' }, { status: 400 });
  } catch (error) {
    return errorResponse(error);
  }
}

async function handleMultipartUpload(request: NextRequest) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Send a multipart form with a token image and metadata fields.' }, { status: 400 });
  }

  const image = form.get('image');
  if (!(image instanceof File)) {
    return NextResponse.json({ error: 'A token logo file is required.' }, { status: 400 });
  }
  if (image.size <= 0 || image.size > MAX_IMAGE_BYTES) {
    return NextResponse.json({ error: 'Token logo must be no larger than 5 MB.' }, { status: 400 });
  }

  const input = metadataInput({
    name: form.get('name'),
    symbol: form.get('symbol'),
    description: form.get('description'),
    twitter: form.get('twitter'),
    telegram: form.get('telegram'),
    website: form.get('website'),
  });

  try {
    const result = await uploadLaunchpadMetadata(
      input,
      new Uint8Array(await image.arrayBuffer()),
      image.type,
    );
    return NextResponse.json({
      state: 'pinned',
      ...result,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This upload endpoint accepts same-origin WELP creator requests only.' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const contentLength = request.headers.get('content-length');
  if (contentLength !== null && (!/^\\d+$/.test(contentLength) || Number(contentLength) > MAX_REQUEST_BODY_BYTES)) {
    return NextResponse.json({ error: 'The metadata upload request is too large.' }, { status: 413, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!checkRateLimit(request)) {
    return NextResponse.json({ error: 'Too many creator metadata uploads. Wait ten minutes and retry.' }, { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '600' } });
  }
  if (request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return handleJsonAction(request);
  }
  return handleMultipartUpload(request);
}
