import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, isAuthError } from '@/lib/auth-helpers';
import { banUserSchema } from '@/lib/validations';
import { ok, notFound, handleError, validationError } from '@/lib/api-response';
import { ZodError } from 'zod';
import { z } from 'zod';

type Params = { params: { id: string } };

const userActionSchema = z.object({
  action: z.enum(['ban', 'unban', 'verify', 'unverify', 'set_trust_score']),
  reason: z.string().optional(),
  trustScore: z.number().min(0).max(100).optional(),
});

// ── PUT /api/admin/users/[id] ──────────────────────────────
// Admin user management: ban, unban, verify, adjust trust score.

export async function PUT(request: NextRequest, { params }: Params) {
  const authResult = requireRole(request, 'ADMIN');
  if (isAuthError(authResult)) return authResult.error;

  try {
    const body = await request.json();
    const { action, reason, trustScore } = userActionSchema.parse(body);

    const user = await prisma.user.findUnique({
      where: { id: params.id },
      select: { id: true, phone: true, role: true },
    });

    if (!user) return notFound('User');

    // Cannot ban another admin
    if (user.role === 'ADMIN') {
      return ok({ message: 'Cannot modify admin accounts' });
    }

    switch (action) {
      case 'ban':
        await prisma.user.update({
          where: { id: params.id },
          data: {
            isBanned: true,
            banReason: reason || 'Violation of terms of service',
          },
        });
        // Also pull all their listings
        await prisma.listing.updateMany({
          where: { userId: params.id, status: 'ACTIVE' },
          data: { status: 'DELETED' },
        });
        break;

      case 'unban':
        await prisma.user.update({
          where: { id: params.id },
          data: { isBanned: false, banReason: null, trustScore: 30 },
        });
        break;

      case 'verify':
        await prisma.user.update({
          where: { id: params.id },
          data: { isVerified: true, trustScore: 80 },
        });
        break;

      case 'unverify':
        await prisma.user.update({
          where: { id: params.id },
          data: { isVerified: false },
        });
        break;

      case 'set_trust_score':
        if (trustScore === undefined) {
          return ok({ message: 'trustScore required' });
        }
        await prisma.user.update({
          where: { id: params.id },
          data: { trustScore },
        });
        break;
    }

    return ok({ message: `User ${action} action applied successfully.` });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}

// ── GET /api/admin/users/[id] ──────────────────────────────
// Get user details including listing history and reports.

export async function GET(request: NextRequest, { params }: Params) {
  const authResult = requireRole(request, 'ADMIN', 'MODERATOR');
  if (isAuthError(authResult)) return authResult.error;

  try {
    const user = await prisma.user.findUnique({
      where: { id: params.id },
      include: {
        listings: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { id: true, title: true, status: true, createdAt: true, viewCount: true },
        },
        reports: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { id: true, productType: true, amount: true, status: true, createdAt: true },
        },
        _count: {
          select: { listings: true, payments: true },
        },
      },
    });

    if (!user) return notFound('User');

    return ok(user);
  } catch (error) {
    return handleError(error);
  }
}
