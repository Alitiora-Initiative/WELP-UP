import { NextResponse } from 'next/server';
import {
  PumpMetadataError,
  uploadMeteoraTokenMetadataFromBytes,
} from '@/lib/server/pump-metadata';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function readText(form: FormData, name: string, maximum: number): string {
  const value = form.get(name);
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maximum);
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const image = form.get('image');
    if (!(image instanceof File)) {
      return NextResponse.json({ error: 'Upload a PNG, JPEG or WebP token logo.' }, { status: 400 });
    }
    if (image.size <= 0 || image.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: 'Token logo must be between 1 byte and 5 MB.' }, { status: 400 });
    }
    const result = await uploadMeteoraTokenMetadataFromBytes({
      name: readText(form, 'name', 32),
      symbol: readText(form, 'symbol', 10).toUpperCase(),
      description: readText(form, 'description', 500),
      website: readText(form, 'website', 500) || undefined,
      twitter: readText(form, 'twitter', 500) || undefined,
      telegram: readText(form, 'telegram', 500) || undefined,
    }, new Uint8Array(await image.arrayBuffer()), image.type);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof PumpMetadataError ? error.status : 502;
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Meteora metadata upload failed.',
    }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
