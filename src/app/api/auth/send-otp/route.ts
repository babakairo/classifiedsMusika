import { NextRequest } from 'next/server';
import { createOtp, sendOtpSms } from '@/lib/auth';
import { sendOtpSchema } from '@/lib/validations';
import { ok, badRequest, tooManyRequests, handleError } from '@/lib/api-response';
import { rateLimit } from '@/lib/redis';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phone } = sendOtpSchema.parse(body);

    // IP-based rate limit: max 10 OTP requests per IP per hour
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    const { allowed, resetIn } = await rateLimit(`otp_ip:${ip}`, 10, 3600);
    if (!allowed) return tooManyRequests(resetIn);

    // Create and send OTP (phone-level rate limit enforced inside createOtp)
    const otp = await createOtp(phone);
    await sendOtpSms(phone, otp);

    return ok({
      message: 'Verification code sent to your phone.',
      expiresIn: 600, // seconds
      // In development, return OTP directly so you can test without SMS
      ...(process.env.NODE_ENV === 'development' ? { devOtp: otp } : {}),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Too many OTP')) {
      return badRequest(error.message, 'OTP_RATE_LIMITED');
    }
    return handleError(error);
  }
}
