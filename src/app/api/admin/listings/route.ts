import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, isAuthError } from '@/lib/auth-helpers';
import { ok, handleError } from '@/lib/api-response';

// ── GET /api/admin/listings ────────────────────────────────
// Admin/Moderator only. Returns pending listings queue.

export async function GET(request: NextRequest) {
  const authResult = requireRole(request, 'ADMIN', 'MODERATOR');
  if (isAuthError(authResult)) return authResult.error;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status') || 'PENDING';
    const page = parseInt(searchParams.get('page') || '1');
    const perPage = 25;

    const [listings, total] = await Promise.all([
      prisma.listing.findMany({
        where: { status: status as 'PENDING' | 'ACTIVE' | 'REJECTED' },
        orderBy: { createdAt: 'asc' }, // FIFO — oldest first
        skip: (page - 1) * perPage,
        take: perPage,
        include: {
          images: { take: 1 },
          category: { select: { name: true } },
          location: { select: { name: true } },
          user: {
            select: {
              id: true,
              phone: true,
              displayName: true,
              trustScore: true,
              isBanned: true,
              listingCount: true,
            },
          },
          _count: { select: { reports: { where: { status: 'OPEN' } } } },
        },
      }),
      prisma.listing.count({ where: { status: status as 'PENDING' | 'ACTIVE' | 'REJECTED' } }),
    ]);

    return ok(listings, 200, { total, page, perPage, totalPages: Math.ceil(total / perPage) });
  } catch (error) {
    return handleError(error);
  }
}
