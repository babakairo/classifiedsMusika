import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { prisma } from '@/lib/prisma';
import { searchListings } from '@/lib/search';
import { ListingCard } from '@/components/listings/ListingCard';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import type { Metadata } from 'next';

interface Props {
  params: { slug: string };
  searchParams: Record<string, string | undefined>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await prisma.category.findUnique({
    where: { slug: params.slug },
  });
  if (!category) return {};

  return {
    title: category.metaTitle || `${category.name} in Zimbabwe`,
    description: category.metaDesc || `Browse ${category.name} listings across Zimbabwe on ZimClassifieds`,
    alternates: { canonical: `https://zimclassifieds.co.zw/category/${params.slug}` },
  };
}

export const revalidate = 300;

export default async function CategoryPage({ params, searchParams }: Props) {
  const category = await prisma.category.findUnique({
    where: { slug: params.slug },
    include: { children: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
  });

  if (!category || !category.isActive) notFound();

  const page = parseInt(searchParams.page || '1');
  const sort = (searchParams.sort as 'newest' | 'price_asc' | 'price_desc') || 'newest';
  const priceMin = searchParams.priceMin ? Number(searchParams.priceMin) : undefined;
  const priceMax = searchParams.priceMax ? Number(searchParams.priceMax) : undefined;
  const locationId = searchParams.locationId ? Number(searchParams.locationId) : undefined;

  const result = await searchListings({
    categoryId: category.id,
    locationId,
    priceMin,
    priceMax,
    sort,
    page,
    perPage: 20,
  });

  const locations = await prisma.location.findMany({
    where: { type: 'province' },
    orderBy: { name: 'asc' },
  });

  return (
    <>
      <Header />
      <main className="container-page py-4">
        {/* Breadcrumb */}
        <nav className="text-sm text-gray-500 mb-3" aria-label="Breadcrumb">
          <ol className="flex items-center gap-1">
            <li><a href="/" className="hover:text-primary-600">Home</a></li>
            <li aria-hidden="true">›</li>
            <li className="text-gray-900 font-medium">{category.name}</li>
          </ol>
        </nav>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* ── Sidebar Filters ─────────────────────── */}
          <aside className="lg:w-64 flex-shrink-0">
            <div className="card p-4">
              <h2 className="font-bold text-gray-900 mb-3">Filter Results</h2>

              {/* Subcategories */}
              {category.children.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-medium text-gray-700 mb-2">Subcategory</h3>
                  <div className="space-y-1">
                    {category.children.map((sub) => (
                      <a
                        key={sub.id}
                        href={`/category/${sub.slug}`}
                        className="block text-sm text-gray-600 hover:text-primary-600 py-1 px-2
                                   rounded hover:bg-primary-50 transition-colors"
                      >
                        {sub.name}
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Location filter */}
              <div className="mb-4">
                <h3 className="text-sm font-medium text-gray-700 mb-2">Location</h3>
                <select className="form-input text-sm py-2">
                  <option value="">All Zimbabwe</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>

              {/* Price range */}
              <div className="mb-4">
                <h3 className="text-sm font-medium text-gray-700 mb-2">Price (USD)</h3>
                <div className="flex gap-2">
                  <input
                    type="number"
                    placeholder="Min"
                    defaultValue={priceMin}
                    className="form-input text-sm py-2 w-1/2"
                    min={0}
                  />
                  <input
                    type="number"
                    placeholder="Max"
                    defaultValue={priceMax}
                    className="form-input text-sm py-2 w-1/2"
                    min={0}
                  />
                </div>
              </div>

              <button className="btn-primary w-full text-sm py-2">
                Apply Filters
              </button>
            </div>
          </aside>

          {/* ── Listings ─────────────────────────────── */}
          <div className="flex-1 min-w-0">
            {/* Header row */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-xl font-bold text-gray-900">{category.name}</h1>
                <p className="text-sm text-gray-500">
                  {result.total.toLocaleString()} listing{result.total !== 1 ? 's' : ''} found
                </p>
              </div>
              <select
                className="form-input text-sm py-2 w-36"
                defaultValue={sort}
              >
                <option value="newest">Newest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>

            {result.listings.length === 0 ? (
              <div className="card p-12 text-center">
                <p className="text-gray-400 text-lg mb-2">No listings found</p>
                <p className="text-sm text-gray-400">
                  Try adjusting your filters or{' '}
                  <a href="/listings/create" className="text-primary-600 hover:underline">
                    post the first one
                  </a>
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {result.listings.map((listing) => (
                    <ListingCard key={listing.id} listing={listing as any} />
                  ))}
                </div>

                {/* Pagination */}
                {result.totalPages > 1 && (
                  <div className="flex items-center justify-center gap-2 mt-6">
                    {page > 1 && (
                      <a href={`?page=${page - 1}`}
                        className="btn-secondary py-2 px-4 text-sm">
                        ← Previous
                      </a>
                    )}
                    <span className="text-sm text-gray-500">
                      Page {page} of {result.totalPages}
                    </span>
                    {page < result.totalPages && (
                      <a href={`?page=${page + 1}`}
                        className="btn-secondary py-2 px-4 text-sm">
                        Next →
                      </a>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
