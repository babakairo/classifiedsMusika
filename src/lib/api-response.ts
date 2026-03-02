import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

// ── Standardized API response helpers ───────────────────────

export function ok<T>(data: T, status = 200, meta?: Record<string, unknown>) {
  return NextResponse.json({ success: true, data, ...(meta ? { meta } : {}) }, { status });
}

export function created<T>(data: T) {
  return ok(data, 201);
}

export function noContent() {
  return new NextResponse(null, { status: 204 });
}

export function badRequest(message: string, code?: string) {
  return NextResponse.json(
    { success: false, error: { code: code || 'BAD_REQUEST', message } },
    { status: 400 }
  );
}

export function unauthorized(message = 'Authentication required') {
  return NextResponse.json(
    { success: false, error: { code: 'UNAUTHORIZED', message } },
    { status: 401 }
  );
}

export function forbidden(message = 'You do not have permission to do this') {
  return NextResponse.json(
    { success: false, error: { code: 'FORBIDDEN', message } },
    { status: 403 }
  );
}

export function notFound(resource = 'Resource') {
  return NextResponse.json(
    { success: false, error: { code: 'NOT_FOUND', message: `${resource} not found` } },
    { status: 404 }
  );
}

export function tooManyRequests(resetIn: number) {
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: `Too many requests. Please try again in ${resetIn} seconds.`,
      },
    },
    {
      status: 429,
      headers: { 'Retry-After': String(resetIn) },
    }
  );
}

export function serverError(message = 'An unexpected error occurred') {
  return NextResponse.json(
    { success: false, error: { code: 'SERVER_ERROR', message } },
    { status: 500 }
  );
}

export function validationError(error: ZodError) {
  const fields = error.issues.map((issue) => ({
    field: issue.path.join('.'),
    message: issue.message,
  }));
  return NextResponse.json(
    {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Validation failed',
        fields,
      },
    },
    { status: 422 }
  );
}

/** Handle any error and return appropriate response */
export function handleError(error: unknown) {
  console.error('[API Error]', error);

  if (error instanceof ZodError) {
    return validationError(error);
  }

  if (error instanceof Error) {
    // Don't leak internal error messages in production
    const message =
      process.env.NODE_ENV === 'development'
        ? error.message
        : 'An unexpected error occurred';
    return serverError(message);
  }

  return serverError();
}
