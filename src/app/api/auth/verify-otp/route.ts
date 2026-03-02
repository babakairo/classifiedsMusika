import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import {
  verifyOtp,
  signAccessToken,
  signRefreshToken,
  storeRefreshToken,
} from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { verifyOtpSchema } from '@/lib/validations';
import { ok, badRequest, handleError } from '@/lib/api-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phone, otp } = verifyOtpSchema.parse(body);

    // Verify OTP and get/create user
    const userId = await verifyOtp(phone, otp);

    // Fetch full user record
    const user = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        phone: true,
        displayName: true,
        role: true,
        isVerified: true,
        avatarUrl: true,
        city: true,
      },
    });

    // Update last seen
    await prisma.user.update({
      where: { id: userId },
      data: { lastSeenAt: new Date() },
    });

    // Generate tokens
    const accessToken = signAccessToken({
      sub: user.id,
      phone: user.phone,
      role: user.role,
    });

    const rawRefreshToken = signRefreshToken(user.id);
    await storeRefreshToken(user.id, rawRefreshToken);

    // Set httpOnly refresh token cookie (30 days)
    const cookieStore = cookies();
    cookieStore.set('refresh_token', rawRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });

    const isNewUser = !user.displayName;

    return ok({
      accessToken,
      user,
      isNewUser,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (
        error.message.includes('OTP expired') ||
        error.message.includes('Incorrect code') ||
        error.message.includes('Too many incorrect')
      ) {
        return badRequest(error.message, 'OTP_INVALID');
      }
    }
    return handleError(error);
  }
}
