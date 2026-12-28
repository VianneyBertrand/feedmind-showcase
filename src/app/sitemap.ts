import type { MetadataRoute } from 'next';

export const revalidate = 86400; // 24h — sitemap is mostly static

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://feedmind.app',
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: 'https://feedmind.app/pricing',
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: 'https://feedmind.app/login',
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: 'https://feedmind.app/signup',
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
  ];
}
