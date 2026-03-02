import { NextRequest } from 'next/server';
import { verifyAccessToken, extractBearerToken } from './auth';
import { unauthorized, forbidden } from './api-response';
import type { UserRole } from '@prisma/client';

// ── Auth helpers for API route handlers ──────────────────────

export interface AuthenticatedUser {
  id: string;
  phone: string;
  role: UserRole;
}

/**
 * Get the authenticated user from request headers.
 * Returns null if not authenticated.
 * Middleware injects x-user-id/role/phone from valid JWT.
 */
export function getAuthUser(request: NextRequest): AuthenticatedUser | null {
  // Try header injection from middleware first (preferred path)
  const userId = request.headers.get('x-user-id');
  const role = request.headers.get('x-user-role') as UserRole | null;
  const phone = request.headers.get('x-user-phone');

  if (userId && role && phone) {
    return { id: userId, role, phone };
  }

  // Fallback: parse Authorization header directly
  // (handles cases where middleware didn't inject, e.g., test env)
  try {
    const token = extractBearerToken(request.headers.get('authorization'));
    if (!token) return null;
    const payload = verifyAccessToken(token);
    return { id: payload.sub, role: payload.role, phone: payload.phone };
  } catch {
    return null;
  }
}

/**
 * Require authentication. Returns user or unauthorized response.
 */
export function requireAuth(
  request: NextRequest
): { user: AuthenticatedUser } | { error: ReturnType<typeof unauthorized> } {
  const user = getAuthUser(request);
  if (!user) return { error: unauthorized() };
  return { user };
}

/**
 * Require specific role. Returns user or forbidden response.
 */
export function requireRole(
  request: NextRequest,
  ...roles: UserRole[]
): { user: AuthenticatedUser } | { error: ReturnType<typeof forbidden> } {
  const user = getAuthUser(request);
  if (!user) return { error: unauthorized() as ReturnType<typeof forbidden> };
  if (!roles.includes(user.role)) return { error: forbidden() };
  return { user };
}

/** Type guard to check if requireAuth returned an error */
export function isAuthError(
  result: { user: AuthenticatedUser } | { error: Response }
): result is { error: Response } {
  return 'error' in result;
}
