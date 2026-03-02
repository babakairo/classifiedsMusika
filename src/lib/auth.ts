import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from './prisma';
import { redis } from './redis';
import type { UserRole } from '@prisma/client';

// ── Constants ────────────────────────────────────────────────

const JWT_SECRET = process.env.JWT_SECRET!;
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET!;
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_DAYS = 30;
const OTP_TTL_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 3;
const OTP_REQUESTS_PER_HOUR = 3;

// ── Types ────────────────────────────────────────────────────

export interface JwtPayload {
  sub: string;       // userId
  phone: string;
  role: UserRole;
  iat?: number;
  exp?: number;
}

// ── OTP ──────────────────────────────────────────────────────

/** Generate a 6-digit OTP */
function generateOtp(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Generate and store OTP for phone number.
 * Enforces hourly rate limiting.
 */
export async function createOtp(phone: string): Promise<string> {
  // Rate limit: max 3 OTP requests per phone per hour
  const rateLimitKey = `otpreq:${phone}`;
  const requests = await redis.incr(rateLimitKey);
  if (requests === 1) await redis.expire(rateLimitKey, 3600);

  if (requests > OTP_REQUESTS_PER_HOUR) {
    throw new Error('Too many OTP requests. Please wait before requesting a new code.');
  }

  // Ensure user record exists before creating OTP (FK constraint requires it)
  // This is a no-op for returning users; creates a stub for first-time registrations.
  await prisma.user.upsert({
    where: { phone },
    create: { phone },
    update: {},
  });

  // Invalidate any previous unused OTP for this phone
  await prisma.otpToken.updateMany({
    where: { phone, used: false },
    data: { used: true },
  });

  const token = generateOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);

  await prisma.otpToken.create({
    data: { phone, token, expiresAt },
  });

  return token;
}

/**
 * Verify OTP and return userId (creates user if first time).
 * Throws on invalid/expired/exceeded attempts.
 */
export async function verifyOtp(phone: string, token: string): Promise<string> {
  const otpRecord = await prisma.otpToken.findFirst({
    where: {
      phone,
      used: false,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (!otpRecord) {
    throw new Error('OTP expired or not found. Please request a new code.');
  }

  if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
    throw new Error('Too many incorrect attempts. Please request a new OTP.');
  }

  if (otpRecord.token !== token) {
    // Increment attempt counter
    await prisma.otpToken.update({
      where: { id: otpRecord.id },
      data: { attempts: { increment: 1 } },
    });
    const remaining = OTP_MAX_ATTEMPTS - otpRecord.attempts - 1;
    throw new Error(`Incorrect code. ${remaining} attempt(s) remaining.`);
  }

  // Mark OTP as used
  await prisma.otpToken.update({
    where: { id: otpRecord.id },
    data: { used: true },
  });

  // Find or create user
  let user = await prisma.user.findUnique({ where: { phone } });
  if (!user) {
    user = await prisma.user.create({
      data: { phone, phoneVerified: true },
    });
  } else if (!user.phoneVerified) {
    await prisma.user.update({
      where: { id: user.id },
      data: { phoneVerified: true },
    });
  }

  return user.id;
}

/** Send OTP via SMS. In production, replace with Africa's Talking / Twilio. */
export async function sendOtpSms(phone: string, otp: string): Promise<void> {
  if (process.env.NODE_ENV === 'development') {
    console.log(`[OTP DEV] Phone: ${phone} → Code: ${otp}`);
    return;
  }

  // Africa's Talking integration
  const apiKey = process.env.AFRICASTALKING_API_KEY!;
  const username = process.env.AFRICASTALKING_USERNAME!;

  const response = await fetch('https://api.africastalking.com/version1/messaging', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      apiKey,
    },
    body: new URLSearchParams({
      username,
      to: phone,
      message: `Your ZimClassifieds verification code is: ${otp}. Valid for ${OTP_TTL_MINUTES} minutes. Do not share this code.`,
      from: 'ZimAds',
    }),
  });

  if (!response.ok) {
    throw new Error(`SMS sending failed: ${await response.text()}`);
  }
}

// ── JWT ──────────────────────────────────────────────────────

export function signAccessToken(payload: Omit<JwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ sub: userId }, JWT_REFRESH_SECRET, {
    expiresIn: `${REFRESH_TOKEN_TTL_DAYS}d`,
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, JWT_REFRESH_SECRET) as { sub: string };
}

// ── Refresh Token DB management ──────────────────────────────

export async function storeRefreshToken(userId: string, rawToken: string): Promise<void> {
  const tokenHash = await bcrypt.hash(rawToken, 10);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_TTL_DAYS);

  await prisma.refreshToken.create({
    data: { userId, tokenHash, expiresAt },
  });
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  // Find matching token by comparing hash
  const tokens = await prisma.refreshToken.findMany({
    where: { revokedAt: null, expiresAt: { gt: new Date() } },
  });

  for (const t of tokens) {
    const match = await bcrypt.compare(rawToken, t.tokenHash);
    if (match) {
      await prisma.refreshToken.update({
        where: { id: t.id },
        data: { revokedAt: new Date() },
      });
      return;
    }
  }
}

export async function validateRefreshToken(userId: string, rawToken: string): Promise<boolean> {
  const tokens = await prisma.refreshToken.findMany({
    where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
  });

  for (const t of tokens) {
    const match = await bcrypt.compare(rawToken, t.tokenHash);
    if (match) return true;
  }
  return false;
}

// ── Extract token from request headers ───────────────────────

export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7);
}
