import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, isAuthError } from '@/lib/auth-helpers';
import { getPaymentProvider, PAYMENT_PRODUCTS } from '@/lib/payments';
import { ok, notFound, forbidden, badRequest, handleError, validationError } from '@/lib/api-response';
import { ZodError } from 'zod';
import { cache } from '@/lib/redis';

// Re-export validation schema from lib
import { z } from 'zod';

const boostSchema = z.object({
  productType: z.enum(['featured_7d', 'urgent_badge', 'featured_urgent_combo', 'bump_top', 'top_search']),
  gateway: z.enum(['ecocash', 'onemoney', 'stripe']),
  phone: z.string().optional(), // Required for EcoCash/OneMoney
});

type Params = { params: { id: string } };

// ── POST /api/listings/[id]/boost ─────────────────────────
// Initiate a paid boost for a listing.

export async function POST(request: NextRequest, { params }: Params) {
  const authResult = requireAuth(request);
  if (isAuthError(authResult)) return authResult.error;
  const { user } = authResult;

  try {
    const body = await request.json();
    const { productType, gateway, phone } = boostSchema.parse(body);

    // Verify listing ownership
    const listing = await prisma.listing.findUnique({
      where: { id: params.id },
      select: { userId: true, status: true, title: true },
    });

    if (!listing) return notFound('Listing');
    if (listing.userId !== user.id) return forbidden();
    if (listing.status === 'DELETED' || listing.status === 'REJECTED') {
      return badRequest('Cannot boost a deleted or rejected listing', 'INVALID_LISTING_STATUS');
    }

    // Mobile money requires phone
    if ((gateway === 'ecocash' || gateway === 'onemoney') && !phone) {
      return badRequest('Phone number required for mobile money payments', 'PHONE_REQUIRED');
    }

    const product = PAYMENT_PRODUCTS[productType];

    // Create pending payment record
    const payment = await prisma.payment.create({
      data: {
        userId: user.id,
        listingId: params.id,
        productType,
        amount: product.price,
        currency: product.currency,
        gateway: gateway.toUpperCase() as 'ECOCASH' | 'ONEMONEY' | 'STRIPE',
        status: 'PENDING',
      },
    });

    // Initiate payment with gateway
    const provider = await getPaymentProvider(gateway);
    const result = await provider.initiate({
      amount: product.price,
      currency: product.currency,
      reference: payment.id,
      phone,
      description: `${product.name} — ${listing.title}`,
      returnUrl: `${process.env.APP_URL}/payments/success?ref=${payment.id}`,
    });

    // Store gateway reference
    await prisma.payment.update({
      where: { id: payment.id },
      data: { gatewayRef: result.gatewayRef, status: 'PROCESSING' },
    });

    return ok({
      paymentId: payment.id,
      amount: product.price,
      currency: product.currency,
      gateway,
      gatewayRef: result.gatewayRef,
      redirectUrl: result.redirectUrl,
      instructions: result.instructions,
      pollUrl: result.pollUrl,
      ussdString: result.ussdString,
    });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}
