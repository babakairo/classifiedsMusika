import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { cache } from '@/lib/redis';
import { ok, handleError } from '@/lib/api-response';

// ── GET /api/categories ─────────────────────────────────────
// Public. Returns all active categories with listing counts.

export async function GET(request: NextRequest) {
  try {
    const cacheKey = 'categories:all';
    const cached = await cache.get(cacheKey);
    if (cached) return ok(cached);

    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      include: {
        children: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
        _count: {
          select: {
            listings: { where: { status: 'ACTIVE', expiresAt: { gt: new Date() } } },
          },
        },
      },
    });

    // Cache for 5 minutes
    await cache.set(cacheKey, categories, 300);

    return ok(categories);
  } catch (error) {
    return handleError(error);
  }
}
