import { NextRequest, NextResponse } from 'next/server';
import {
  LaunchpadMetadataError,
  uploadLaunchpadMetadata,
} from '@/lib/server/launchpad-metadata';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

export async function POST(request: NextRequest) {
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
  if (image.size <= 0 || image.size > 5 * 1024 * 1024) {
    return NextResponse.json({ error: 'Token logo must be no larger than 5 MB.' }, { status: 400 });
  }

  const text = (key: string) => {
    const value = form.get(key);
    return typeof value === 'string' ? value.trim() : '';
  };

  try {
    const result = await uploadLaunchpadMetadata({
      name: text('name'),
      symbol: text('symbol'),
      description: text('description'),
      twitter: text('twitter'),
      telegram: text('telegram'),
      website: text('website'),
    }, new Uint8Array(await image.arrayBuffer()), image.type);

    return NextResponse.json({
      state: 'pinned',
      ...result,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const status = error instanceof LaunchpadMetadataError ? error.status : 502;
    const message = error instanceof Error ? error.message : 'Token metadata could not be pinned.';
    return NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
  }
}
