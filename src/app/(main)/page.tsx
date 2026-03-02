import { Suspense } from 'react';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getFeaturedListings } from '@/lib/search';
import { ListingCard } from '@/components/listings/ListingCard';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: "ZimClassifieds — Zimbabwe's #1 Marketplace",
  description:
    'Buy, sell, rent and find anything in Zimbabwe. Free ads for cars, property, jobs, electronics and more.',
};

// Revalidate every 60 seconds (ISR)
export const revalidate = 60;

async function getHomepageData() {
  const [categories, featured, latest] = await Promise.all([
    prisma.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: { sortOrder: 'asc' },
      include: {
        _count: {
          select: {
            listings: { where: { status: 'ACTIVE', expiresAt: { gt: new Date() } } },
          },
        },
      },
    }),
    getFeaturedListings(undefined, 6),
    prisma.listing.findMany({
      where: { status: 'ACTIVE', expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      take: 12,
      include: {
        images: { where: { isPrimary: true }, take: 1 },
        category: { select: { name: true, slug: true } },
        location: { select: { name: true, slug: true } },
        user: { select: { id: true, displayName: true, isVerified: true } },
      },
    }),
  ]);

  return { categories, featured, latest };
}

export default async function HomePage() {
  const { categories, featured, latest } = await getHomepageData();

  const categoryIcons: Record<string, string> = {
    property: '🏠',
    vehicles: '🚗',
    electronics: '📱',
    jobs: '💼',
    services: '🛠️',
    agriculture: '🌾',
    'animals-pets': '🐄',
    other: '📦',
  };

  const topCities = [
    { name: 'Harare', slug: 'harare' },
    { name: 'Bulawayo', slug: 'bulawayo' },
    { name: 'Mutare', slug: 'mutare' },
    { name: 'Gweru', slug: 'gweru' },
    { name: 'Masvingo', slug: 'masvingo' },
    { name: 'Kwekwe', slug: 'kwekwe' },
    { name: 'Kadoma', slug: 'kadoma' },
    { name: 'Chinhoyi', slug: 'chinhoyi' },
  ];

  return (
    <>
      <Header />
      <main>
        {/* ── Hero Section ─────────────────────────────── */}
        <section className="bg-gradient-to-br from-primary-700 to-primary-900 text-white">
          <div className="container-page py-8 sm:py-12">
            <div className="max-w-2xl">
              <h1 className="text-2xl sm:text-4xl font-bold mb-2">
                Zimbabwe&apos;s #1 Marketplace
              </h1>
              <p className="text-primary-100 mb-6 text-sm sm:text-base">
                Buy, sell, rent and find anything — free classifieds across all of Zimbabwe
              </p>

              <form action="/search" method="get" className="flex gap-0">
                <input
                  type="search"
                  name="query"
                  placeholder="What are you looking for?"
                  className="flex-1 px-4 py-3 rounded-l-xl text-gray-900 bg-white
                             focus:outline-none focus:ring-2 focus:ring-gold-500
                             text-base min-h-[52px]"
                  aria-label="Search listings"
                />
                <button
                  type="submit"
                  className="bg-gold-500 hover:bg-gold-600 text-gray-900 font-bold
                             px-6 py-3 rounded-r-xl transition-colors min-h-[52px]
                             whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              {/* Popular searches */}
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="text-primary-200 text-xs">Popular:</span>
                {['Toyota Hilux', '3-bed house Harare', 'iPhone 14', 'Driver job'].map((q) => (
                  <Link
                    key={q}
                    href={`/search?query=${encodeURIComponent(q)}`}
                    className="text-xs bg-white/10 hover:bg-white/20 text-white
                               px-2 py-1 rounded-full transition-colors"
                  >
                    {q}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Categories Grid ───────────────────────────── */}
        <section className="container-page py-6">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Browse Categories</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/category/${cat.slug}`}
                className="card p-3 flex flex-col items-center text-center
                           hover:border-primary-300 hover:shadow-md transition-all
                           group"
              >
                <span className="text-2xl mb-1" aria-hidden="true">
                  {categoryIcons[cat.slug] || '📋'}
                </span>
                <span className="text-xs font-medium text-gray-700 group-hover:text-primary-600
                                 leading-tight">
                  {cat.name}
                </span>
                <span className="text-xs text-gray-400 mt-0.5">
                  {cat._count.listings.toLocaleString()}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* ── Featured Listings ─────────────────────────── */}
        {featured.length > 0 && (
          <section className="bg-gold-50 py-6">
            <div className="container-page">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-lg" aria-hidden="true">⭐</span>
                  <h2 className="text-lg font-bold text-gray-900">Featured Listings</h2>
                </div>
                <Link href="/search?isFeatured=true"
                  className="text-sm text-primary-600 hover:underline font-medium">
                  View all →
                </Link>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {featured.map((listing) => (
                  <ListingCard key={listing.id} listing={listing as any} />
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Latest Listings ───────────────────────────── */}
        <section className="container-page py-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-gray-900">Latest Listings</h2>
            <Link href="/search" className="text-sm text-primary-600 hover:underline font-medium">
              View all →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {latest.map((listing) => (
              <ListingCard key={listing.id} listing={listing as any} />
            ))}
          </div>
        </section>

        {/* ── Browse by City ────────────────────────────── */}
        <section className="bg-gray-100 py-6">
          <div className="container-page">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Browse by City</h2>
            <div className="flex flex-wrap gap-2">
              {topCities.map((city) => (
                <Link
                  key={city.slug}
                  href={`/search?locationSlug=${city.slug}`}
                  className="bg-white px-4 py-2 rounded-full text-sm font-medium
                             text-gray-700 hover:bg-primary-600 hover:text-white
                             border border-gray-200 transition-colors"
                >
                  📍 {city.name}
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* ── Trust Bar ─────────────────────────────────── */}
        <section className="container-page py-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
            {[
              { icon: '✅', text: 'Free to Post' },
              { icon: '📱', text: 'Mobile Friendly' },
              { icon: '💬', text: 'WhatsApp Contact' },
              { icon: '🇿🇼', text: 'Built for Zimbabwe' },
              { icon: '🔒', text: 'Safe & Secure' },
            ].map((item) => (
              <div key={item.text} className="flex flex-col items-center gap-1">
                <span className="text-2xl" aria-hidden="true">{item.icon}</span>
                <span className="text-xs font-medium text-gray-600">{item.text}</span>
              </div>
            ))}
          </div>
        </section>

        {/* ── Post CTA ──────────────────────────────────── */}
        <section className="bg-primary-600 text-white py-8">
          <div className="container-page text-center">
            <h2 className="text-xl sm:text-2xl font-bold mb-2">Have something to sell?</h2>
            <p className="text-primary-100 mb-5 text-sm">
              Post your first ad free in under 2 minutes — no registration required
            </p>
            <Link
              href="/listings/create"
              className="inline-block bg-gold-500 text-gray-900 font-bold
                         px-8 py-3 rounded-xl hover:bg-gold-600 transition-colors
                         text-base"
            >
              Post Your Free Ad Now →
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
