import { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';

// ── Dynamic sitemap generation ─────────────────────────────────
// Auto-generates sitemap with all active listings and category pages
// Submitted to Google Search Console for ZW indexing

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const BASE_URL = 'https://zimclassifieds.co.zw';
  const now = new Date();

  const [categories, listings] = await Promise.all([
    // Category has no updatedAt — select slug only
    prisma.category.findMany({
      where: { isActive: true },
      select: { slug: true },
    }),
    prisma.listing.findMany({
      where: { status: 'ACTIVE', expiresAt: { gt: now } },
      select: { slug: true, updatedAt: true, createdAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 10000, // Sitemap limit
    }),
  ]);

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: now, changeFrequency: 'hourly', priority: 1.0 },
    { url: `${BASE_URL}/listings/create`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${BASE_URL}/about`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE_URL}/safety`, lastModified: now, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE_URL}/terms`, lastModified: now, changeFrequency: 'yearly', priority: 0.2 },
  ];

  // Category pages — no updatedAt on Category model, use current time
  const categoryPages: MetadataRoute.Sitemap = categories.map((cat) => ({
    url: `${BASE_URL}/category/${cat.slug}`,
    lastModified: now,
    changeFrequency: 'hourly' as const,
    priority: 0.9,
  }));

  // Listing detail pages
  const listingPages: MetadataRoute.Sitemap = listings.map((listing) => ({
    url: `${BASE_URL}/listings/${listing.slug}`,
    lastModified: listing.updatedAt,
    changeFrequency: 'weekly' as const,
    priority: 0.7,
  }));

  return [...staticPages, ...categoryPages, ...listingPages];
}
