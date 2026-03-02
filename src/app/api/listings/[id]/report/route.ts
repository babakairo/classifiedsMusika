import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/auth-helpers';
import { reportListingSchema } from '@/lib/validations';
import { ok, notFound, badRequest, handleError, validationError } from '@/lib/api-response';
import { ZodError } from 'zod';
import { rateLimit } from '@/lib/redis';

type Params = { params: { id: string } };

// ── POST /api/listings/[id]/report ────────────────────────
// Anyone (even unauthenticated) can report. Auth optional.

export async function POST(request: NextRequest, { params }: Params) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';

    // Rate limit reports: 5 per IP per hour
    const { allowed, resetIn } = await rateLimit(`report_ip:${ip}`, 5, 3600);
    if (!allowed) {
      return badRequest(`Too many reports. Try again in ${resetIn} seconds.`, 'RATE_LIMITED');
    }

    const user = getAuthUser(request); // null if not logged in
    const body = await request.json();
    const { reason, description } = reportListingSchema.parse(body);

    const listing = await prisma.listing.findUnique({
      where: { id: params.id },
      select: { id: true, status: true },
    });

    if (!listing || listing.status === 'DELETED') return notFound('Listing');

    // Prevent duplicate reports from same user
    if (user) {
      const existing = await prisma.report.findFirst({
        where: { listingId: params.id, reporterId: user.id, status: 'OPEN' },
      });
      if (existing) {
        return badRequest('You have already reported this listing', 'ALREADY_REPORTED');
      }
    }

    await prisma.report.create({
      data: {
        listingId: params.id,
        reporterId: user?.id || null,
        reason,
        description,
      },
    });

    // Auto-flag listing if it has 3+ open reports
    const reportCount = await prisma.report.count({
      where: { listingId: params.id, status: 'OPEN' },
    });

    if (reportCount >= 3) {
      await prisma.listing.update({
        where: { id: params.id },
        data: { status: 'PENDING' }, // Pull from live, queue for review
      });
    }

    return ok({ message: 'Thank you for your report. We will review it shortly.' });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}
