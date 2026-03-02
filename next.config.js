/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Allow images from S3 and CDN
    remotePatterns: [
      {
        protocol: 'https',
        hostname: process.env.S3_BUCKET_DOMAIN || '*.r2.cloudflarestorage.com',
      },
      {
        protocol: 'https',
        hostname: '*.amazonaws.com',
      },
      {
        protocol: 'https',
        hostname: 'img.zimclassifieds.co.zw',
      },
    ],
    // Optimize for low bandwidth — serve WebP where supported
    formats: ['image/webp', 'image/avif'],
    minimumCacheTTL: 86400, // 24 hours CDN cache
  },

  // Security headers
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-eval' 'unsafe-inline'", // Next.js requires this
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "font-src 'self' https://fonts.gstatic.com",
              "style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com",
              "connect-src 'self' https://api.stripe.com",
              "frame-src https://js.stripe.com",
            ].join('; '),
          },
        ],
      },
    ];
  },

  // Compress responses
  compress: true,

  // Power page-level redirects
  async redirects() {
    return [
      {
        source: '/post',
        destination: '/listings/create',
        permanent: false,
      },
    ];
  },

  // Experimental features
  experimental: {
    serverComponentsExternalPackages: ['sharp', 'ioredis'],
  },
};

module.exports = nextConfig;
