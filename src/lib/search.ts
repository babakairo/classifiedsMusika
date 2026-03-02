import { prisma } from './prisma';
import { cache } from './redis';
import type { Prisma, ListingStatus } from '@prisma/client';

// ── Search using PostgreSQL Full-Text Search ─────────────────
// MVP choice: No Elasticsearch needed at this scale.
// PostgreSQL's tsvector handles <500K listings efficiently.

export interface SearchFilters {
  query?: string;
  categoryId?: number;
  locationId?: number;
  priceMin?: number;
  priceMax?: number;
  condition?: string;
  currency?: string;
  isFeatured?: boolean;
  sort?: 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'relevance';
  page?: number;
  perPage?: number;
}

export interface SearchResult {
  listings: ListingWithRelations[];
  total: number;
  page: number;
  perPage: number;
  totalPages: number;
}

// The listing shape returned for cards
type ListingWithRelations = Prisma.ListingGetPayload<{
  include: {
    images: { where: { isPrimary: true }; take: 1 };
    category: { select: { name: true; slug: true } };
    location: { select: { name: true; slug: true } };
    user: { select: { id: true; displayName: true; isVerified: true } };
  };
}>;

export async function searchListings(filters: SearchFilters): Promise<SearchResult> {
  const {
    query,
    categoryId,
    locationId,
    priceMin,
    priceMax,
    condition,
    currency = 'USD',
    isFeatured,
    sort = 'newest',
    page = 1,
    perPage = 20,
  } = filters;

  const skip = (page - 1) * perPage;

  // Build the where clause
  const where: Prisma.ListingWhereInput = {
    status: 'ACTIVE' as ListingStatus,
    expiresAt: { gt: new Date() },
  };

  if (categoryId) where.categoryId = categoryId;
  if (locationId) where.locationId = locationId;
  if (condition) where.condition = condition;
  if (priceMin !== undefined || priceMax !== undefined) {
    where.price = {};
    if (priceMin !== undefined) where.price.gte = priceMin;
    if (priceMax !== undefined) where.price.lte = priceMax;
  }
  if (isFeatured) {
    where.isFeatured = true;
    where.featureUntil = { gt: new Date() };
  }

  // Build order by
  let orderBy: Prisma.ListingOrderByWithRelationInput[] = [];

  // Always show featured first
  const featuredFirst: Prisma.ListingOrderByWithRelationInput = {
    isFeatured: 'desc',
  };

  switch (sort) {
    case 'price_asc':
      orderBy = [featuredFirst, { price: 'asc' }];
      break;
    case 'price_desc':
      orderBy = [featuredFirst, { price: 'desc' }];
      break;
    case 'oldest':
      orderBy = [featuredFirst, { createdAt: 'asc' }];
      break;
    case 'newest':
    default:
      orderBy = [featuredFirst, { createdAt: 'desc' }];
  }

  // Full-text search via raw query if search term provided
  if (query && query.trim().length > 0) {
    return await fullTextSearch(query, where, orderBy, { page, perPage, skip });
  }

  // Standard prisma query (no FTS needed)
  const [listings, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      orderBy,
      skip,
      take: perPage,
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        category: { select: { name: true, slug: true } },
        location: { select: { name: true, slug: true } },
        user: { select: { id: true, displayName: true, isVerified: true } },
      },
    }),
    prisma.listing.count({ where }),
  ]);

  return {
    listings: listings as ListingWithRelations[],
    total,
    page,
    perPage,
    totalPages: Math.ceil(total / perPage),
  };
}

/**
 * Full-text search using PostgreSQL tsvector.
 * Falls back to ILIKE if tsquery parsing fails (e.g., single character).
 */
async function fullTextSearch(
  query: string,
  baseWhere: Prisma.ListingWhereInput,
  orderBy: Prisma.ListingOrderByWithRelationInput[],
  pagination: { page: number; perPage: number; skip: number }
): Promise<SearchResult> {
  const { page, perPage, skip } = pagination;

  // Sanitize query for tsquery
  const sanitized = query
    .trim()
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .join(' & ');

  if (!sanitized) {
    return { listings: [], total: 0, page, perPage, totalPages: 0 };
  }

  try {
    // Use PostgreSQL full-text search with ranking
    // We can't use prisma.$queryRaw in a combined way with relations easily,
    // so we get IDs first, then fetch with Prisma
    const ids: { id: string; rank: number }[] = await prisma.$queryRaw`
      SELECT id,
             ts_rank(
               setweight(to_tsvector('english', title), 'A') ||
               setweight(to_tsvector('english', description), 'B'),
               plainto_tsquery('english', ${sanitized})
             ) AS rank
      FROM listings
      WHERE status = 'ACTIVE'
        AND "expiresAt" > NOW()
        AND (
          setweight(to_tsvector('english', title), 'A') ||
          setweight(to_tsvector('english', description), 'B')
        ) @@ plainto_tsquery('english', ${sanitized})
      ORDER BY "isFeatured" DESC, rank DESC
      LIMIT ${perPage}
      OFFSET ${skip}
    `;

    const countResult: { count: bigint }[] = await prisma.$queryRaw`
      SELECT COUNT(*) as count
      FROM listings
      WHERE status = 'ACTIVE'
        AND "expiresAt" > NOW()
        AND (
          setweight(to_tsvector('english', title), 'A') ||
          setweight(to_tsvector('english', description), 'B')
        ) @@ plainto_tsquery('english', ${sanitized})
    `;

    const total = Number(countResult[0]?.count ?? 0);

    if (ids.length === 0) {
      return { listings: [], total: 0, page, perPage, totalPages: 0 };
    }

    // Fetch full listing data with relations
    const listingIds = ids.map((r) => r.id);
    const listings = await prisma.listing.findMany({
      where: { id: { in: listingIds } },
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        category: { select: { name: true, slug: true } },
        location: { select: { name: true, slug: true } },
        user: { select: { id: true, displayName: true, isVerified: true } },
      },
    });

    // Preserve rank order
    const idIndexMap = new Map(ids.map((r, i) => [r.id, i]));
    listings.sort((a, b) => (idIndexMap.get(a.id) ?? 0) - (idIndexMap.get(b.id) ?? 0));

    return {
      listings: listings as ListingWithRelations[],
      total,
      page,
      perPage,
      totalPages: Math.ceil(total / perPage),
    };
  } catch {
    // Fallback to ILIKE if FTS fails
    const where: Prisma.ListingWhereInput = {
      status: 'ACTIVE',
      expiresAt: { gt: new Date() },
      OR: [
        { title: { contains: query, mode: 'insensitive' } },
        { description: { contains: query, mode: 'insensitive' } },
      ],
    };

    const [listings, total] = await Promise.all([
      prisma.listing.findMany({
        where,
        orderBy,
        skip,
        take: perPage,
        include: {
          images: { where: { isPrimary: true }, take: 1 },
          category: { select: { name: true, slug: true } },
          location: { select: { name: true, slug: true } },
          user: { select: { id: true, displayName: true, isVerified: true } },
        },
      }),
      prisma.listing.count({ where }),
    ]);

    return {
      listings: listings as ListingWithRelations[],
      total,
      page,
      perPage,
      totalPages: Math.ceil(total / perPage),
    };
  }
}

/**
 * Get featured listings for homepage/category — cached.
 */
export async function getFeaturedListings(
  categoryId?: number,
  limit: number = 8
): Promise<ListingWithRelations[]> {
  const cacheKey = `featured:${categoryId || 'all'}:${limit}`;
  const cached = await cache.get<ListingWithRelations[]>(cacheKey);
  if (cached) return cached;

  const listings = await prisma.listing.findMany({
    where: {
      status: 'ACTIVE',
      isFeatured: true,
      featureUntil: { gt: new Date() },
      expiresAt: { gt: new Date() },
      ...(categoryId ? { categoryId } : {}),
    },
    orderBy: [{ boostUntil: 'desc' }, { createdAt: 'desc' }],
    take: limit,
    include: {
      images: { where: { isPrimary: true }, take: 1 },
      category: { select: { name: true, slug: true } },
      location: { select: { name: true, slug: true } },
      user: { select: { id: true, displayName: true, isVerified: true } },
    },
  });

  await cache.set(cacheKey, listings, 30); // Cache 30 seconds
  return listings as ListingWithRelations[];
}

/** Generate a URL-safe slug from a title + unique ID */
export function generateSlug(title: string, id: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
    .replace(/^-|-$/g, '');

  return `${base}-${id.slice(-8)}`;
}
