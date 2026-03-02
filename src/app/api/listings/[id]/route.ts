import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, isAuthError, getAuthUser } from '@/lib/auth-helpers';
import { updateListingSchema } from '@/lib/validations';
import { ok, notFound, forbidden, handleError, validationError } from '@/lib/api-response';
import { cache } from '@/lib/redis';
import { ZodError } from 'zod';

type Params = { params: { id: string } };

// ── GET /api/listings/[id] ─────────────────────────────────
// Public. Returns single listing detail.

export async function GET(request: NextRequest, { params }: Params) {
  try {
    // Try cache first
    const cacheKey = `listing:${params.id}`;
    const cached = await cache.get(cacheKey);
    if (cached) return ok(cached);

    const listing = await prisma.listing.findFirst({
      where: {
        OR: [{ id: params.id }, { slug: params.id }],
        status: 'ACTIVE',
        expiresAt: { gt: new Date() },
      },
      include: {
        images: { orderBy: { sortOrder: 'asc' } },
        category: true,
        location: { include: { parent: true } },
        user: {
          select: {
            id: true,
            displayName: true,
            isVerified: true,
            createdAt: true,
            listingCount: true,
            avatarUrl: true,
          },
        },
      },
    });

    if (!listing) return notFound('Listing');

    // Increment view count asynchronously (fire and forget)
    prisma.listing
      .update({
        where: { id: listing.id },
        data: { viewCount: { increment: 1 } },
      })
      .catch(() => {});

    // Cache for 5 minutes
    await cache.set(cacheKey, listing, 300);

    return ok(listing);
  } catch (error) {
    return handleError(error);
  }
}

// ── PUT /api/listings/[id] ─────────────────────────────────
// Requires auth. Owner or admin only.

export async function PUT(request: NextRequest, { params }: Params) {
  const authResult = requireAuth(request);
  if (isAuthError(authResult)) return authResult.error;
  const { user } = authResult;

  try {
    const listing = await prisma.listing.findUnique({
      where: { id: params.id },
      select: { userId: true, status: true, slug: true },
    });

    if (!listing) return notFound('Listing');

    // Only owner or admin can edit
    if (listing.userId !== user.id && user.role !== 'ADMIN' && user.role !== 'MODERATOR') {
      return forbidden();
    }

    const body = await request.json();
    const data = updateListingSchema.parse(body);

    // Build a clean Prisma-safe update object (exclude Zod-only fields like imageKeys)
    const { imageKeys, categoryId, locationId, attributes, ...rest } = data;
    const updateData: Record<string, unknown> = {
      ...rest,
      ...(attributes !== undefined ? { attributes: attributes as object } : {}),
      ...(categoryId !== undefined ? { categoryId } : {}),
      ...(locationId !== undefined ? { locationId } : {}),
      // Re-queue for moderation if content changed significantly
      status: listing.status === 'ACTIVE' && (data.title || data.description)
        ? 'PENDING'
        : undefined,
      updatedAt: new Date(),
    };
    // Remove undefined values to avoid Prisma type issues
    Object.keys(updateData).forEach(k => updateData[k] === undefined && delete updateData[k]);

    const updated = await prisma.listing.update({
      where: { id: params.id },
      data: updateData as Parameters<typeof prisma.listing.update>[0]['data'],
    });

    // Bust cache
    await cache.del(`listing:${params.id}`);
    await cache.del(`listing:${listing.slug}`);

    return ok({ id: updated.id, slug: updated.slug, status: updated.status });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}

// ── DELETE /api/listings/[id] ──────────────────────────────
// Soft delete. Owner or admin only.

export async function DELETE(request: NextRequest, { params }: Params) {
  const authResult = requireAuth(request);
  if (isAuthError(authResult)) return authResult.error;
  const { user } = authResult;

  try {
    const listing = await prisma.listing.findUnique({
      where: { id: params.id },
      select: { userId: true, slug: true },
    });

    if (!listing) return notFound('Listing');

    if (listing.userId !== user.id && user.role !== 'ADMIN') {
      return forbidden();
    }

    await prisma.$transaction([
      prisma.listing.update({
        where: { id: params.id },
        data: { status: 'DELETED' },
      }),
      prisma.user.update({
        where: { id: listing.userId },
        data: { listingCount: { decrement: 1 } },
      }),
    ]);

    await cache.del(`listing:${params.id}`);
    await cache.del(`listing:${listing.slug}`);

    return ok({ message: 'Listing deleted successfully' });
  } catch (error) {
    return handleError(error);
  }
}
