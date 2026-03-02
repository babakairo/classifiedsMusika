import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, isAuthError } from '@/lib/auth-helpers';
import { ok, handleError } from '@/lib/api-response';
import { cache } from '@/lib/redis';

// ── GET /api/admin/stats ───────────────────────────────────
// Platform-wide stats for admin dashboard.

export async function GET(request: NextRequest) {
  const authResult = requireRole(request, 'ADMIN', 'MODERATOR');
  if (isAuthError(authResult)) return authResult.error;

  try {
    const cacheKey = 'admin:stats';
    const cached = await cache.get(cacheKey);
    if (cached) return ok(cached);

    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [
      totalListings,
      activeListings,
      pendingListings,
      totalUsers,
      newUsersToday,
      newUsersWeek,
      revenueMonth,
      revenueWeek,
      topCategories,
      openReports,
    ] = await Promise.all([
      prisma.listing.count(),
      prisma.listing.count({ where: { status: 'ACTIVE' } }),
      prisma.listing.count({ where: { status: 'PENDING' } }),
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: dayAgo } } }),
      prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      prisma.payment.aggregate({
        where: { status: 'COMPLETED', paidAt: { gte: monthAgo } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { status: 'COMPLETED', paidAt: { gte: weekAgo } },
        _sum: { amount: true },
      }),
      prisma.category.findMany({
        select: {
          name: true,
          _count: { select: { listings: { where: { status: 'ACTIVE' } } } },
        },
        orderBy: { listings: { _count: 'desc' } },
        take: 5,
      }),
      prisma.report.count({ where: { status: 'OPEN' } }),
    ]);

    const stats = {
      listings: { total: totalListings, active: activeListings, pending: pendingListings },
      users: { total: totalUsers, newToday: newUsersToday, newThisWeek: newUsersWeek },
      revenue: {
        thisMonth: Number(revenueMonth._sum.amount || 0),
        thisWeek: Number(revenueWeek._sum.amount || 0),
      },
      topCategories: topCategories.map((c) => ({
        name: c.name,
        count: c._count.listings,
      })),
      moderation: { openReports },
    };

    await cache.set(cacheKey, stats, 60); // Cache 60 seconds

    return ok(stats);
  } catch (error) {
    return handleError(error);
  }
}
