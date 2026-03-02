import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, isAuthError } from '@/lib/auth-helpers';
import { moderateListingSchema } from '@/lib/validations';
import { ok, notFound, handleError, validationError } from '@/lib/api-response';
import { decreaseTrustScore, increaseTrustScore } from '@/lib/fraud';
import { cache } from '@/lib/redis';
import { ZodError } from 'zod';

type Params = { params: { id: string } };

// ── PUT /api/admin/listings/[id] ───────────────────────────
// Approve or reject a listing.

export async function PUT(request: NextRequest, { params }: Params) {
  const authResult = requireRole(request, 'ADMIN', 'MODERATOR');
  if (isAuthError(authResult)) return authResult.error;
  const { user: admin } = authResult;

  try {
    const body = await request.json();
    const { action, reason } = moderateListingSchema.parse(body);

    const listing = await prisma.listing.findUnique({
      where: { id: params.id },
      select: { id: true, userId: true, status: true, slug: true, categoryId: true },
    });

    if (!listing) return notFound('Listing');

    if (action === 'approve') {
      await prisma.listing.update({
        where: { id: params.id },
        data: {
          status: 'ACTIVE',
          publishedAt: new Date(),
          rejectionReason: null,
        },
      });

      // Reward user for good listing
      await increaseTrustScore(listing.userId, 2);

      await cache.del(`listing:${params.id}`);
      await cache.del(`listing:${listing.slug}`);
      await cache.del(`featured:${listing.categoryId}:8`);

      return ok({ message: 'Listing approved and is now live.' });
    } else {
      await prisma.listing.update({
        where: { id: params.id },
        data: {
          status: 'REJECTED',
          rejectionReason: reason || 'Does not meet our guidelines.',
        },
      });

      // Penalize user trust score
      await decreaseTrustScore(listing.userId, 10);

      await cache.del(`listing:${params.id}`);
      await cache.del(`listing:${listing.slug}`);

      return ok({ message: 'Listing rejected.' });
    }
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}
