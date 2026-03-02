import { NextRequest } from 'next/server';
import { cookies } from 'next/headers';
import { revokeRefreshToken } from '@/lib/auth';
import { ok } from '@/lib/api-response';

export async function POST(request: NextRequest) {
  const cookieStore = cookies();
  const rawRefreshToken = cookieStore.get('refresh_token')?.value;

  if (rawRefreshToken) {
    // Revoke in DB (fire and forget — don't block response)
    revokeRefreshToken(rawRefreshToken).catch(() => {});

    // Clear cookie
    cookieStore.set('refresh_token', '', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 0,
      path: '/',
    });
  }

  return ok({ message: 'Logged out successfully' });
}
