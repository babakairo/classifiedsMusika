import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/contexts/AuthContext';
import { Toaster } from '@/components/ui/Toaster';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap', // Show system font while loading — faster perceived load
  preload: true,
});

export const metadata: Metadata = {
  title: {
    default: "ZimClassifieds — Zimbabwe's #1 Marketplace",
    template: '%s | ZimClassifieds',
  },
  description:
    'Buy, sell, rent and find anything in Zimbabwe. Free classifieds for cars, property, jobs, electronics and more.',
  keywords: ['zimbabwe classifieds', 'buy sell zimbabwe', 'cars zimbabwe', 'houses harare'],
  authors: [{ name: 'ZimClassifieds' }],
  creator: 'ZimClassifieds',
  openGraph: {
    type: 'website',
    locale: 'en_ZW',
    url: 'https://zimclassifieds.co.zw',
    siteName: 'ZimClassifieds',
    title: "ZimClassifieds — Zimbabwe's #1 Marketplace",
    description: 'Buy, sell, rent and find anything in Zimbabwe.',
  },
  twitter: {
    card: 'summary_large_image',
    title: "ZimClassifieds",
    description: 'Buy, sell, rent and find anything in Zimbabwe.',
  },
  robots: { index: true, follow: true },
  manifest: '/manifest.json',
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-touch-icon.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#1A7F3C',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        {/* Preconnect to CDN for faster image loads */}
        <link rel="preconnect" href={process.env.NEXT_PUBLIC_CDN_URL || ''} crossOrigin="" />
      </head>
      <body className={`${inter.className} bg-gray-50 text-gray-900 antialiased`}>
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
