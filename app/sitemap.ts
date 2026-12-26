import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://welpup.fun';
  const now = new Date();
  const routes = [
    '',
    '/coins',
    '/trade',
    '/launch',
    '/rewards',
    '/portfolio',
    '/liquidity',
    '/pool-stages',
    '/devnet-evidence',
    '/system-status',
    '/docs',
    '/whitepaper',
    '/safety',
    '/terms',
    '/privacy',
  ];
  return routes.map((path) => ({
    url: `${base}${path}`,
    lastModified: now,
    changeFrequency: 'daily' as const,
    priority: path === '' ? 1 : path === '/coins' || path === '/launch' ? 0.9 : 0.7,
  }));
}
