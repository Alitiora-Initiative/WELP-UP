import type { Metadata } from 'next';

const SITE_URL = 'https://welpup.fun';
const SITE_NAME = 'WELP UP!';
const SITE_IMAGE = `${SITE_URL}/welp-up-logo.svg';

type WelpSocialMetadataInput = {
  title: string;
  description: string;
  path: string;
};

type WelpSocialMetadata = Pick<Metadata, 'openGraph' | 'twitter'>;

/**
 * Build route-specific share metadata so social previews never inherit the
 * homepage URL or homepage copy on a different route.
 */
export function createWelpSocialMetadata({
  title,
  description,
  path,
}: WelpSocialMetadataInput): WelpSocialMetadata {
  const url = new URL(path, SITE_URL).toString();
  const cleanTitle = title.replace(/\\s*[·—]\\s*WELP UP!?$/i, '').trim();
  const socialTitle = `${cleanTitle || title} · WELP UP!`;

  return {
    openGraph: {
      type: 'website',
      url,
      siteName: SITE_NAME,
      title: socialTitle,
      description,
      images: [{ url: SITE_IMAGE, width: 512, height: 512, alt: 'WELP UP! logo' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: socialTitle,
      description,
      images: [SITE_IMAGE],
    },
  };
}
