import { NextRequest } from 'next/server';
import { requireAuth, isAuthError } from '@/lib/auth-helpers';
import { processAndUploadImage, validateImageFile } from '@/lib/storage';
import { ok, badRequest, forbidden, tooManyRequests, handleError } from '@/lib/api-response';
import { rateLimit } from '@/lib/redis';

// ── POST /api/upload ───────────────────────────────────────
// Handles multipart image upload with server-side compression.
// Returns S3 key and CDN URLs for all variants.

export const runtime = 'nodejs'; // Required for Sharp

export async function POST(request: NextRequest) {
  const authResult = requireAuth(request);
  if (isAuthError(authResult)) return authResult.error;
  const { user } = authResult;

  try {
    // Rate limit: 30 uploads per user per day
    const { allowed, resetIn } = await rateLimit(`upload:${user.id}`, 30, 86400);
    if (!allowed) return tooManyRequests(resetIn);

    const formData = await request.formData();
    const files = formData.getAll('images') as File[];

    if (!files || files.length === 0) {
      return badRequest('No images provided');
    }

    if (files.length > 15) {
      return badRequest('Maximum 15 images per listing');
    }

    const uploadedImages = await Promise.all(
      files.map(async (file) => {
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        // Validate before processing
        validateImageFile(buffer, file.type, 10); // 10MB max before compression

        const result = await processAndUploadImage(
          buffer,
          `listings/${user.id}`,
          file.name
        );

        return result;
      })
    );

    return ok(uploadedImages);
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes('Only JPEG') ||
        error.message.includes('under') ||
        error.message.includes('Maximum')
      ) {
        return badRequest(error.message, 'INVALID_IMAGE');
      }
    }
    return handleError(error);
  }
}

// ── POST /api/upload/presign ───────────────────────────────
// Alternative: get a presigned URL for direct browser → S3 upload.
// Use this for very large files to bypass the API server.
export async function PUT(request: NextRequest) {
  const authResult = requireAuth(request);
  if (isAuthError(authResult)) return authResult.error;
  const { user } = authResult;

  try {
    const { filename, contentType } = await request.json();

    const { getPresignedUploadUrl } = await import('@/lib/storage');

    const key = `listings/${user.id}/${Date.now()}-${filename}`;
    const presignedUrl = await getPresignedUploadUrl(key, contentType);

    return ok({ presignedUrl, key });
  } catch (error) {
    return handleError(error);
  }
}
