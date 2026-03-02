import { z } from 'zod';

// ── Shared Zod Schemas ────────────────────────────────────────
// Used on both frontend (form validation) and backend (API validation).

// Zimbabwe phone number regex: +263 followed by 9 digits
const ZW_PHONE_REGEX = /^\+263[0-9]{9}$/;

export const phoneSchema = z
  .string()
  .regex(ZW_PHONE_REGEX, 'Enter a valid Zimbabwe phone number (+263XXXXXXXXX)');

export const otpSchema = z
  .string()
  .length(6, 'OTP must be 6 digits')
  .regex(/^\d+$/, 'OTP must contain only digits');

// ── Auth ──────────────────────────────────────────────────────

export const sendOtpSchema = z.object({
  phone: phoneSchema,
});

export const verifyOtpSchema = z.object({
  phone: phoneSchema,
  otp: otpSchema,
});

// ── Listing ───────────────────────────────────────────────────

export const createListingSchema = z.object({
  categoryId: z.number().int().positive('Please select a category'),
  locationId: z.number().int().positive('Please select a location'),
  title: z
    .string()
    .min(10, 'Title must be at least 10 characters')
    .max(150, 'Title must be under 150 characters'),
  description: z
    .string()
    .min(30, 'Please add more detail — buyers need information')
    .max(2000, 'Description must be under 2000 characters'),
  price: z.number().positive().max(10_000_000).optional(),
  priceCurrency: z.enum(['USD', 'ZIG']).default('USD'),
  priceNegotiable: z.boolean().default(false),
  condition: z.enum(['new', 'used', 'refurbished']).optional(),
  contactPhone: phoneSchema,
  contactWhatsapp: phoneSchema.optional(),
  contactEmail: z.string().email().optional(),
  showPhone: z.boolean().default(true),
  attributes: z.record(z.unknown()).default({}),
  imageKeys: z.array(z.string()).max(15, 'Maximum 15 images allowed').default([]),
});

export type CreateListingInput = z.infer<typeof createListingSchema>;

export const updateListingSchema = createListingSchema.partial().extend({
  status: z.enum(['ACTIVE', 'SOLD', 'DELETED']).optional(),
});

export const listingFilterSchema = z.object({
  query: z.string().optional(),
  categoryId: z.coerce.number().int().optional(),
  locationId: z.coerce.number().int().optional(),
  priceMin: z.coerce.number().min(0).optional(),
  priceMax: z.coerce.number().min(0).optional(),
  condition: z.enum(['new', 'used', 'refurbished']).optional(),
  sort: z.enum(['newest', 'oldest', 'price_asc', 'price_desc', 'relevance']).default('newest'),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(50).default(20),
});

// ── Payment ───────────────────────────────────────────────────

export const initiatePaymentSchema = z.object({
  listingId: z.string().cuid(),
  productType: z.enum([
    'featured_7d',
    'urgent_badge',
    'featured_urgent_combo',
    'bump_top',
    'top_search',
  ]),
  gateway: z.enum(['ecocash', 'onemoney', 'stripe']),
  phone: phoneSchema.optional(), // Required for mobile money
});

// ── Report ────────────────────────────────────────────────────

export const reportListingSchema = z.object({
  reason: z.enum(['SPAM', 'SCAM', 'PROHIBITED', 'WRONG_CATEGORY', 'DUPLICATE', 'OFFENSIVE', 'OTHER']),
  description: z.string().max(500).optional(),
});

// ── User profile ─────────────────────────────────────────────

export const updateProfileSchema = z.object({
  displayName: z.string().min(2).max(100).optional(),
  email: z.string().email().optional(),
  bio: z.string().max(500).optional(),
  city: z.string().max(100).optional(),
  province: z.string().max(50).optional(),
});

// ── Admin ─────────────────────────────────────────────────────

export const moderateListingSchema = z.object({
  action: z.enum(['approve', 'reject']),
  reason: z.string().max(500).optional(),
});

export const banUserSchema = z.object({
  reason: z.string().min(10).max(500),
});
