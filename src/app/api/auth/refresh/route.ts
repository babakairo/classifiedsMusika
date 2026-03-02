import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import {
  verifyRefreshToken,
  validateRefreshToken,
  signAccessToken,
  signRefreshToken,
  storeRefreshToken,
  revokeRefreshToken,
} from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ok, unauthorized, handleError } from '@/lib/api-response';

export async function POST(request: NextRequest) {
  try {
    const cookieStore = cookies();
    const rawRefreshToken = cookieStore.get('refresh_token')?.value;

    if (!rawRefreshToken) return unauthorized('No refresh token');

    // Verify JWT signature
    let payload: { sub: string };
    try {
      payload = verifyRefreshToken(rawRefreshToken);
    } catch {
      return unauthorized('Invalid refresh token');
    }

    // Verify token exists in DB and isn't revoked
    const valid = await validateRefreshToken(payload.sub, rawRefreshToken);
    if (!valid) return unauthorized('Refresh token revoked');

    // Fetch user
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, phone: true, role: true, isBanned: true },
    });

    if (!user || user.isBanned) {
      return unauthorized('Account not accessible');
    }

    // Token rotation: revoke old, issue new
    await revokeRefreshToken(rawRefreshToken);

    const newAccessToken = signAccessToken({
      sub: user.id,
      phone: user.phone,
      role: user.role,
    });
    const newRefreshToken = signRefreshToken(user.id);
    await storeRefreshToken(user.id, newRefreshToken);

    // Update cookie
    cookieStore.set('refresh_token', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });

    return ok({ accessToken: newAccessToken });
  } catch (error) {
    return handleError(error);
  }
}
