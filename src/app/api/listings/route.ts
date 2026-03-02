import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { searchListings, generateSlug } from '@/lib/search';
import { runFraudChecks } from '@/lib/fraud';
import { requireAuth, isAuthError } from '@/lib/auth-helpers';
import { createListingSchema, listingFilterSchema } from '@/lib/validations';
import { ok, created, validationError, badRequest, forbidden, handleError } from '@/lib/api-response';
import { ZodError } from 'zod';
import { cache } from '@/lib/redis';

// ── GET /api/listings ─────────────────────────────────────────
// Public. Returns paginated, filtered listings.

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    const filters = listingFilterSchema.parse({
      query: searchParams.get('query') || undefined,
      categoryId: searchParams.get('categoryId') || undefined,
      locationId: searchParams.get('locationId') || undefined,
      priceMin: searchParams.get('priceMin') || undefined,
      priceMax: searchParams.get('priceMax') || undefined,
      condition: searchParams.get('condition') || undefined,
      sort: searchParams.get('sort') || 'newest',
      page: searchParams.get('page') || '1',
      perPage: searchParams.get('perPage') || '20',
    });

    const result = await searchListings(filters);

    return ok(result.listings, 200, {
      page: result.page,
      perPage: result.perPage,
      total: result.total,
      totalPages: result.totalPages,
    });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}

// ── POST /api/listings ────────────────────────────────────────
// Requires authentication.

export async function POST(request: NextRequest) {
  const authResult = requireAuth(request);
  if (isAuthError(authResult)) return authResult.error;
  const { user } = authResult;

  try {
    const body = await request.json();
    const data = createListingSchema.parse(body);

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim();

    // ── Fraud checks ─────────────────────────────────────────
    const fraudResult = await runFraudChecks({
      userId: user.id,
      title: data.title,
      description: data.description,
      price: data.price,
      contactPhone: data.contactPhone,
      ipAddress: ip,
    });

    if (!fraudResult.passed && fraudResult.action === 'reject') {
      return forbidden(
        fraudResult.reason === 'user_banned'
          ? 'Your account has been suspended.'
          : 'Your listing could not be submitted. Please review our guidelines.'
      );
    }

    // Determine initial status
    const status = fraudResult.action === 'approve' ? 'ACTIVE' : 'PENDING';

    // ── Create listing ────────────────────────────────────────
    const listingId = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
    const slug = generateSlug(data.title, listingId);

    const listing = await prisma.$transaction(async (tx) => {
      const newListing = await tx.listing.create({
        data: {
          userId: user.id,
          categoryId: data.categoryId,
          locationId: data.locationId,
          title: data.title,
          description: data.description,
          price: data.price,
          priceCurrency: data.priceCurrency,
          priceNegotiable: data.priceNegotiable,
          condition: data.condition,
          contactPhone: data.contactPhone,
          contactWhatsapp: data.contactWhatsapp || data.contactPhone,
          contactEmail: data.contactEmail,
          showPhone: data.showPhone,
          attributes: data.attributes as object,
          slug,
          status: status as 'ACTIVE' | 'PENDING',
          publishedAt: status === 'ACTIVE' ? new Date() : null,
        },
      });

      // Attach images if provided (keys from prior upload)
      if (data.imageKeys.length > 0) {
        const imageRecords = data.imageKeys.map((key, index) => ({
          listingId: newListing.id,
          url: `${process.env.CDN_BASE_URL}/${key}/original.webp`,
          thumbnailUrl: `${process.env.CDN_BASE_URL}/${key}/thumbnail.webp`,
          cdnUrl: `${process.env.CDN_BASE_URL}/${key}/medium.webp`,
          sortOrder: index,
          isPrimary: index === 0,
        }));

        await tx.listingImage.createMany({ data: imageRecords });
      }

      // Increment user listing count
      await tx.user.update({
        where: { id: user.id },
        data: { listingCount: { increment: 1 } },
      });

      return newListing;
    });

    // Invalidate category cache
    await cache.del(`featured:${data.categoryId}:8`);
    await cache.del(`featured:all:8`);

    return created({
      id: listing.id,
      slug: listing.slug,
      status: listing.status,
      message:
        status === 'ACTIVE'
          ? 'Your listing is now live!'
          : 'Your listing is under review and will be published shortly.',
    });
  } catch (error) {
    if (error instanceof ZodError) return validationError(error);
    return handleError(error);
  }
}
