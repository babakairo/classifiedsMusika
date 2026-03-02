import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getPaymentProvider, PAYMENT_PRODUCTS, ProductType } from '@/lib/payments';
import { ok, badRequest, handleError } from '@/lib/api-response';
import { cache } from '@/lib/redis';

// ── POST /api/payments/webhook ─────────────────────────────
// Called by payment gateways when payment status changes.
// Must be publicly accessible (no auth).

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get('content-type') || '';
    let body: string;
    let gateway: string;

    // Detect gateway from headers or query param
    const gatewayParam = new URL(request.url).searchParams.get('gateway') || 'paynow';
    gateway = gatewayParam;

    body = await request.text();

    // ── Verify webhook signature ──────────────────────────
    const signature = request.headers.get('stripe-signature') || '';
    const provider = await getPaymentProvider(gateway === 'stripe' ? 'stripe' : 'ecocash');
    const isValid = provider.verifyWebhook(body, signature);

    if (!isValid && process.env.NODE_ENV === 'production') {
      return badRequest('Invalid webhook signature', 'INVALID_SIGNATURE');
    }

    // ── Parse payment reference ───────────────────────────
    let paymentRef: string | undefined;
    let gatewayStatus: string | undefined;

    if (gateway === 'stripe') {
      const event = JSON.parse(body);
      if (event.type === 'payment_intent.succeeded') {
        paymentRef = event.data.object.metadata.reference;
        gatewayStatus = 'paid';
      } else if (event.type === 'payment_intent.payment_failed') {
        paymentRef = event.data.object.metadata.reference;
        gatewayStatus = 'failed';
      } else {
        // Other Stripe events we don't handle
        return ok({ received: true });
      }
    } else {
      // Paynow (EcoCash/OneMoney) — form-encoded body
      const params = new URLSearchParams(body);
      paymentRef = params.get('reference') || undefined;
      gatewayStatus = params.get('status') || undefined;
    }

    if (!paymentRef) {
      return ok({ received: true, note: 'No reference found' });
    }

    // ── Find payment record ───────────────────────────────
    const payment = await prisma.payment.findUnique({
      where: { id: paymentRef },
      include: { listing: { select: { id: true, categoryId: true, userId: true } } },
    });

    if (!payment) {
      return ok({ received: true, note: 'Payment not found — may be duplicate webhook' });
    }

    // Idempotency: skip if already processed
    if (payment.status === 'COMPLETED' || payment.status === 'FAILED') {
      return ok({ received: true, note: 'Already processed' });
    }

    // ── Process based on status ───────────────────────────
    const isPaid = ['paid', 'succeeded', 'completed'].includes(
      (gatewayStatus || '').toLowerCase()
    );

    if (isPaid) {
      const product = PAYMENT_PRODUCTS[payment.productType as ProductType];
      const now = new Date();

      // Calculate boost expiry
      const boostUntil = product.durationDays > 0
        ? new Date(now.getTime() + product.durationDays * 24 * 60 * 60 * 1000)
        : undefined;

      await prisma.$transaction(async (tx) => {
        // Update payment
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: 'COMPLETED', paidAt: now, expiresAt: boostUntil },
        });

        // Apply boost to listing
        if (payment.listingId) {
          const updates: Record<string, unknown> = {};

          if (['featured_7d', 'featured_urgent_combo', 'top_search'].includes(payment.productType)) {
            updates.isFeatured = true;
            updates.featureUntil = boostUntil;
          }

          if (['urgent_badge', 'featured_urgent_combo'].includes(payment.productType)) {
            updates.isUrgent = true;
            updates.boostUntil = boostUntil;
          }

          if (payment.productType === 'bump_top') {
            // Bump: update the createdAt to now (moves to top of newest sort)
            updates.publishedAt = now;
          }

          if (Object.keys(updates).length > 0) {
            await tx.listing.update({
              where: { id: payment.listingId },
              data: updates,
            });
          }
        }
      });

      // Bust caches
      if (payment.listing) {
        await cache.del(`listing:${payment.listing.id}`);
        await cache.del(`featured:${payment.listing.categoryId}:8`);
        await cache.del(`featured:all:8`);
      }

      console.log(`[Webhook] Payment ${payment.id} completed — ${payment.productType} applied`);
    } else {
      // Failed payment
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'FAILED' },
      });
      console.log(`[Webhook] Payment ${payment.id} failed — status: ${gatewayStatus}`);
    }

    return ok({ received: true });
  } catch (error) {
    // Always return 200 to gateway to prevent retries on our internal errors
    console.error('[Webhook Error]', error);
    return ok({ received: true, error: 'Internal processing error' });
  }
}
