import { prisma } from './prisma';
import { redis, rateLimit } from './redis';

// ── Fraud Detection ──────────────────────────────────────────

export interface FraudCheckResult {
  passed: boolean;
  reason?: string;
  action: 'approve' | 'review' | 'reject';
}

// Known scam patterns common in Zimbabwe classifieds
const SCAM_PATTERNS: RegExp[] = [
  /send\s*(money|deposit|transfer)\s*first/i,
  /western\s*union/i,
  /money\s*gram/i,
  /i\s*am\s*(out|outside)\s*(of\s*)?the\s*country/i,
  /ship(ping)?\s*(from|outside)/i,
  /god\s*bless/i,
  /100%\s*legit/i,
  /no\s*scam/i,
  /trust\s*me\s*i/i,
  /urgently\s*(selling|need)\s*money/i,
  /in\s*(the\s*)?(army|military)\s*(overseas|abroad)/i,
];

// Prohibited content
const PROHIBITED_PATTERNS: RegExp[] = [
  /\b(cocaine|heroin|marijuana|dagga|mbanje|drugs? for sale)\b/i,
  /\b(escort|prostitut|sex\s*work|adult\s*service)\b/i,
  /\b(stolen|hijacked|carjacked)\b/i,
  /\b(counterfeit|fake\s*(notes?|money|currency))\b/i,
  /\b(weapons?|guns?|ammo|ammunition)\s*for\s*sale/i,
];

/**
 * Run all fraud checks on a new listing submission.
 */
export async function runFraudChecks(params: {
  userId: string;
  title: string;
  description: string;
  price?: number;
  contactPhone?: string;
  ipAddress?: string;
}): Promise<FraudCheckResult> {
  const { userId, title, description, price, contactPhone, ipAddress } = params;
  const combinedText = `${title} ${description}`;

  // 1. Check for prohibited content
  for (const pattern of PROHIBITED_PATTERNS) {
    if (pattern.test(combinedText)) {
      await flagUser(userId, 'prohibited_content');
      return {
        passed: false,
        reason: 'prohibited_content',
        action: 'reject',
      };
    }
  }

  // 2. Check for known scam patterns
  const scamMatches = SCAM_PATTERNS.filter((p) => p.test(combinedText));
  if (scamMatches.length >= 2) {
    return {
      passed: false,
      reason: 'scam_pattern_detected',
      action: 'review',
    };
  }

  // 3. Rate limit — max 10 listing submissions per user per day
  const dailyKey = `listing_submit:${userId}:${new Date().toISOString().slice(0, 10)}`;
  const { allowed: submissionAllowed } = await rateLimit(dailyKey, 10, 86400);
  if (!submissionAllowed) {
    return {
      passed: false,
      reason: 'daily_submission_limit_exceeded',
      action: 'reject',
    };
  }

  // 4. IP-based rate limit — max 20 listings per IP per day
  if (ipAddress) {
    const ipKey = `listing_ip:${ipAddress}:${new Date().toISOString().slice(0, 10)}`;
    const { allowed: ipAllowed } = await rateLimit(ipKey, 20, 86400);
    if (!ipAllowed) {
      return {
        passed: false,
        reason: 'ip_limit_exceeded',
        action: 'reject',
      };
    }
  }

  // 5. Duplicate detection — similar title from same user in last 24h
  const recentListings = await prisma.listing.findMany({
    where: {
      userId,
      createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      status: { not: 'DELETED' },
    },
    select: { title: true },
  });

  const normalizedTitle = normalizeText(title);
  const duplicate = recentListings.find((l) => {
    return similarity(normalizeText(l.title), normalizedTitle) > 0.85;
  });

  if (duplicate) {
    return {
      passed: false,
      reason: 'duplicate_listing_detected',
      action: 'review',
    };
  }

  // 6. Check user trust score
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { trustScore: true, isBanned: true, listingCount: true },
  });

  if (!user) {
    return { passed: false, reason: 'user_not_found', action: 'reject' };
  }

  if (user.isBanned) {
    return { passed: false, reason: 'user_banned', action: 'reject' };
  }

  // 7. Check if phone is in scam blocklist
  if (contactPhone) {
    const isBlocked = await redis.get(`blocklist:phone:${contactPhone}`);
    if (isBlocked) {
      return { passed: false, reason: 'phone_blocklisted', action: 'reject' };
    }
  }

  // 8. Price sanity check (extreme values may indicate error or scam)
  if (price !== undefined) {
    if (price < 0) {
      return { passed: false, reason: 'invalid_price', action: 'reject' };
    }
    if (price > 5_000_000) {
      return { passed: false, reason: 'price_too_high', action: 'review' };
    }
  }

  // Determine action based on trust score
  const action = user.trustScore >= 50 ? 'approve' : 'review';

  return { passed: true, action };
}

/**
 * Block a phone number (admin action).
 */
export async function blockPhone(phone: string, reason: string): Promise<void> {
  await redis.set(`blocklist:phone:${phone}`, reason);
}

/**
 * Increase user trust score after positive interaction.
 */
export async function increaseTrustScore(userId: string, points: number): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: {
      trustScore: {
        increment: points,
      },
    },
  });

  // Clamp to 100
  await prisma.$executeRaw`
    UPDATE users SET trust_score = LEAST(trust_score, 100) WHERE id = ${userId}
  `;
}

/**
 * Decrease user trust score and potentially flag/ban.
 */
export async function decreaseTrustScore(userId: string, points: number): Promise<void> {
  const user = await prisma.user.update({
    where: { id: userId },
    data: {
      trustScore: {
        decrement: points,
      },
    },
  });

  // Auto-ban if score drops below 10
  if ((user.trustScore - points) < 10) {
    await prisma.user.update({
      where: { id: userId },
      data: { isBanned: true, banReason: 'Trust score too low — repeated violations' },
    });
  }
}

async function flagUser(userId: string, reason: string): Promise<void> {
  // Store flag in Redis for quick lookup
  await redis.set(`user:flag:${userId}`, reason, 'EX', 86400 * 7);
}

// ── Text similarity helpers ─────────────────────────────────

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
}

/** Simple bigram-based string similarity (0–1) */
function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigrams = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bigram = a.slice(i, i + 2);
    bigrams.set(bigram, (bigrams.get(bigram) || 0) + 1);
  }

  let intersections = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bigram = b.slice(i, i + 2);
    const count = bigrams.get(bigram) || 0;
    if (count > 0) {
      bigrams.set(bigram, count - 1);
      intersections++;
    }
  }

  return (2.0 * intersections) / (a.length + b.length - 2);
}
