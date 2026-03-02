import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import sharp from 'sharp';
import crypto from 'crypto';
import path from 'path';

// ── S3 Client (compatible with AWS S3, Cloudflare R2, Hetzner) ──

const s3 = new S3Client({
  region: process.env.S3_REGION || 'us-east-1',
  endpoint: process.env.S3_ENDPOINT, // For R2/Hetzner: provide custom endpoint
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY!,
    secretAccessKey: process.env.S3_SECRET_KEY!,
  },
  forcePathStyle: !!process.env.S3_ENDPOINT, // Required for non-AWS S3
});

const BUCKET = process.env.S3_BUCKET!;
const CDN_BASE = process.env.CDN_BASE_URL || `https://${BUCKET}.s3.amazonaws.com`;

// ── Image variant sizes ──────────────────────────────────────

const IMAGE_VARIANTS = {
  thumbnail: { width: 320, height: 240, quality: 70 },
  medium:    { width: 640, height: 480, quality: 75 },
  large:     { width: 1200, height: 900, quality: 80 },
} as const;

export type ImageVariant = keyof typeof IMAGE_VARIANTS;

export interface UploadedImage {
  key: string;
  url: string;
  thumbnailUrl: string;
  mediumUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

// ── Image processing and upload ──────────────────────────────

/**
 * Process and upload an image from a Buffer.
 * Generates thumbnail, medium, and large variants.
 * Returns URLs for all variants.
 */
export async function processAndUploadImage(
  buffer: Buffer,
  folder: string = 'listings',
  originalFilename: string = 'image.jpg'
): Promise<UploadedImage> {
  // Generate a unique key
  const id = crypto.randomBytes(16).toString('hex');
  const ext = path.extname(originalFilename).toLowerCase() || '.jpg';
  const baseKey = `${folder}/${id}`;

  // Get image metadata
  const metadata = await sharp(buffer).metadata();
  const originalWidth = metadata.width || 0;
  const originalHeight = metadata.height || 0;

  // Process original to WebP for main storage
  const originalProcessed = await sharp(buffer)
    .rotate() // Auto-rotate based on EXIF
    .resize(IMAGE_VARIANTS.large.width, IMAGE_VARIANTS.large.height, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: IMAGE_VARIANTS.large.quality })
    .toBuffer();

  // Generate thumbnail
  const thumbnailBuffer = await sharp(buffer)
    .rotate()
    .resize(IMAGE_VARIANTS.thumbnail.width, IMAGE_VARIANTS.thumbnail.height, {
      fit: 'cover',
      position: 'centre',
    })
    .webp({ quality: IMAGE_VARIANTS.thumbnail.quality })
    .toBuffer();

  // Generate medium
  const mediumBuffer = await sharp(buffer)
    .rotate()
    .resize(IMAGE_VARIANTS.medium.width, IMAGE_VARIANTS.medium.height, {
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: IMAGE_VARIANTS.medium.quality })
    .toBuffer();

  // Upload all variants in parallel
  const [_original, _thumb, _medium] = await Promise.all([
    uploadToS3(`${baseKey}/original.webp`, originalProcessed, 'image/webp'),
    uploadToS3(`${baseKey}/thumbnail.webp`, thumbnailBuffer, 'image/webp'),
    uploadToS3(`${baseKey}/medium.webp`, mediumBuffer, 'image/webp'),
  ]);

  return {
    key: `${baseKey}/original.webp`,
    url: `${CDN_BASE}/${baseKey}/original.webp`,
    thumbnailUrl: `${CDN_BASE}/${baseKey}/thumbnail.webp`,
    mediumUrl: `${CDN_BASE}/${baseKey}/medium.webp`,
    width: originalWidth,
    height: originalHeight,
    sizeBytes: originalProcessed.length,
  };
}

async function uploadToS3(
  key: string,
  body: Buffer,
  contentType: string
): Promise<void> {
  await s3.send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable', // 1 year — images are content-addressed
    })
  );
}

/**
 * Delete all variants of an uploaded image by base key.
 */
export async function deleteImage(baseKey: string): Promise<void> {
  const variants = ['original.webp', 'thumbnail.webp', 'medium.webp'];
  await Promise.all(
    variants.map((v) =>
      s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: `${baseKey}/${v}` }))
    )
  );
}

/**
 * Generate a pre-signed URL for client-side direct upload.
 * Use this for large file uploads to bypass the API server.
 */
export async function getPresignedUploadUrl(
  key: string,
  contentType: string = 'image/jpeg',
  expiresIn: number = 300 // 5 minutes
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(s3, command, { expiresIn });
}

/** Validate uploaded file is an image and under size limit */
export function validateImageFile(
  buffer: Buffer,
  mimeType: string,
  maxSizeMb: number = 5
): void {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(mimeType)) {
    throw new Error('Only JPEG, PNG and WebP images are allowed.');
  }

  const maxBytes = maxSizeMb * 1024 * 1024;
  if (buffer.length > maxBytes) {
    throw new Error(`Image must be under ${maxSizeMb}MB.`);
  }
}
