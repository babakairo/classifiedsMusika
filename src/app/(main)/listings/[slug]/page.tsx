import { notFound } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { ListingContactActions, ReportInlineButton } from '@/components/listings/ListingContactActions';
import { WhatsAppButton } from '@/components/listings/WhatsAppButton';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import type { Metadata } from 'next';

interface Props {
  params: { slug: string };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const listing = await prisma.listing.findFirst({
    where: { slug: params.slug, status: 'ACTIVE' },
    include: { images: { take: 1 } },
  });

  if (!listing) return {};

  return {
    title: listing.metaTitle || `${listing.title} | ZimClassifieds`,
    description: listing.metaDesc || listing.description.slice(0, 155),
    openGraph: {
      title: listing.title,
      description: listing.description.slice(0, 200),
      images: listing.images[0] ? [listing.images[0].url] : [],
    },
    alternates: { canonical: `https://zimclassifieds.co.zw/listings/${params.slug}` },
  };
}

export default async function ListingDetailPage({ params }: Props) {
  const listing = await prisma.listing.findFirst({
    where: {
      OR: [{ slug: params.slug }, { id: params.slug }],
      status: 'ACTIVE',
      expiresAt: { gt: new Date() },
    },
    include: {
      images: { orderBy: { sortOrder: 'asc' } },
      category: true,
      location: { include: { parent: { select: { name: true, slug: true } } } },
      user: {
        select: {
          id: true,
          displayName: true,
          isVerified: true,
          createdAt: true,
          listingCount: true,
          avatarUrl: true,
          city: true,
        },
      },
    },
  });

  if (!listing) notFound();

  // Increment view count (non-blocking)
  prisma.listing
    .update({ where: { id: listing.id }, data: { viewCount: { increment: 1 } } })
    .catch(() => {});

  const whatsappPhone = listing.contactWhatsapp || listing.contactPhone;
  const formattedPrice =
    listing.price !== null
      ? `$${Number(listing.price).toLocaleString()} ${listing.priceCurrency}`
      : 'Contact for price';

  // JSON-LD structured data
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: listing.title,
    description: listing.description,
    image: listing.images.map((i) => i.url),
    offers: {
      '@type': 'Offer',
      price: listing.price,
      priceCurrency: listing.priceCurrency,
      availability: 'https://schema.org/InStock',
      seller: {
        '@type': 'Person',
        name: listing.user.displayName || 'Seller',
      },
    },
  };

  return (
    <>
      <Header />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main className="container-page py-4">
        {/* Breadcrumb */}
        <nav className="text-sm text-gray-500 mb-3">
          <ol className="flex items-center gap-1 flex-wrap">
            <li><Link href="/" className="hover:text-primary-600">Home</Link></li>
            <li aria-hidden>›</li>
            <li>
              <Link href={`/category/${listing.category.slug}`}
                className="hover:text-primary-600">
                {listing.category.name}
              </Link>
            </li>
            <li aria-hidden>›</li>
            <li className="text-gray-900 truncate max-w-[200px]">{listing.title}</li>
          </ol>
        </nav>

        <div className="lg:grid lg:grid-cols-3 lg:gap-6">
          {/* ── Left column (⅔ width) ───────────────── */}
          <div className="lg:col-span-2">
            {/* Image Gallery */}
            <div className="card overflow-hidden mb-4">
              {listing.images.length > 0 ? (
                <div>
                  {/* Primary image */}
                  <div className="relative aspect-[4/3] bg-gray-100">
                    <Image
                      src={listing.images[0].url}
                      alt={listing.title}
                      fill
                      className="object-cover"
                      priority
                      sizes="(max-width: 768px) 100vw, 66vw"
                    />
                    {listing.isFeatured && (
                      <span className="absolute top-3 left-3 badge-featured">⭐ Featured</span>
                    )}
                    {listing.isUrgent && (
                      <span className="absolute top-3 left-3 mt-6 badge-urgent">🔥 Urgent</span>
                    )}
                  </div>

                  {/* Thumbnail strip */}
                  {listing.images.length > 1 && (
                    <div className="flex gap-2 p-3 overflow-x-auto">
                      {listing.images.map((img, idx) => (
                        <div key={img.id}
                          className="relative w-16 h-12 flex-shrink-0 rounded-lg overflow-hidden bg-gray-100">
                          <Image
                            src={img.thumbnailUrl || img.url}
                            alt={`Photo ${idx + 1}`}
                            fill
                            className="object-cover"
                            sizes="64px"
                            loading="lazy"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="aspect-[4/3] bg-gray-200 flex items-center justify-center">
                  <span className="text-gray-400 text-sm">No photos</span>
                </div>
              )}
            </div>

            {/* Title & Price */}
            <div className="card p-4 mb-4">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 mb-2">
                {listing.title}
              </h1>
              <div className="flex items-baseline gap-2 mb-2">
                <span className="text-2xl font-bold text-primary-700">{formattedPrice}</span>
                {listing.priceNegotiable && (
                  <span className="text-sm text-gray-500">(Negotiable)</span>
                )}
              </div>
              <div className="flex items-center gap-3 text-sm text-gray-500">
                <span className="flex items-center gap-1">
                  📍 {listing.location.name}
                  {listing.location.parent && `, ${listing.location.parent.name}`}
                </span>
                <span>·</span>
                <span>
                  {new Date(listing.createdAt).toLocaleDateString('en-ZW', {
                    day: 'numeric', month: 'short', year: 'numeric',
                  })}
                </span>
                <span>·</span>
                <span>{listing.viewCount} views</span>
              </div>
            </div>

            {/* Key Details (attributes) */}
            {Object.keys(listing.attributes as object).length > 0 && (
              <div className="card p-4 mb-4">
                <h2 className="font-bold text-gray-900 mb-3">Details</h2>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {Object.entries(listing.attributes as Record<string, unknown>).map(([k, v]) => (
                    <div key={k} className="bg-gray-50 rounded-lg p-3">
                      <dt className="text-xs text-gray-500 capitalize">
                        {k.replace(/_/g, ' ')}
                      </dt>
                      <dd className="text-sm font-medium text-gray-900 mt-0.5">
                        {String(v)}
                      </dd>
                    </div>
                  ))}
                  {listing.condition && (
                    <div className="bg-gray-50 rounded-lg p-3">
                      <dt className="text-xs text-gray-500">Condition</dt>
                      <dd className="text-sm font-medium text-gray-900 mt-0.5 capitalize">
                        {listing.condition}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>
            )}

            {/* Description */}
            <div className="card p-4 mb-4">
              <h2 className="font-bold text-gray-900 mb-3">Description</h2>
              <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-line">
                {listing.description}
              </p>
            </div>

            {/* Safety Tips */}
            <details className="card p-4 mb-4">
              <summary className="font-medium text-amber-700 cursor-pointer flex items-center gap-2">
                ⚠️ Safety Tips — Read Before Contacting
              </summary>
              <ul className="mt-3 space-y-1.5 text-sm text-gray-600 list-disc list-inside">
                <li>Meet in a safe, public place (shopping centre, police station)</li>
                <li>Never send money or deposit before viewing the item</li>
                <li>Bring someone with you when meeting strangers</li>
                <li>Verify the item works before paying</li>
                <li>Be cautious of deals that seem too good to be true</li>
                <li>
                  <ReportInlineButton listingId={listing.id} />
                </li>
              </ul>
            </details>
          </div>

          {/* ── Right column (⅓ width — desktop) ─────── */}
          <aside className="lg:col-span-1">
            {/* Seller card — sticky on desktop */}
            <div className="card p-4 lg:sticky lg:top-20">
              <h2 className="font-bold text-gray-900 mb-4">Seller Information</h2>

              <div className="flex items-center gap-3 mb-4">
                <div className="w-12 h-12 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-primary-700 font-bold text-lg">
                    {(listing.user.displayName || 'S')[0].toUpperCase()}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-1">
                    <p className="font-medium text-gray-900">
                      {listing.user.displayName || 'Seller'}
                    </p>
                    {listing.user.isVerified && (
                      <span className="text-primary-600 text-xs">✅ Verified</span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">
                    {listing.user.listingCount} listing{listing.user.listingCount !== 1 ? 's' : ''}
                    {' · '}Member since{' '}
                    {new Date(listing.user.createdAt).toLocaleDateString('en-ZW', {
                      month: 'short', year: 'numeric',
                    })}
                  </p>
                </div>
              </div>

              <ListingContactActions
                listingId={listing.id}
                listingTitle={listing.title}
                whatsappPhone={whatsappPhone}
                contactPhone={listing.contactPhone}
                showPhone={listing.showPhone}
              />

              <div className="mt-4 pt-4 border-t border-gray-100">
                <Link
                  href={`/users/${listing.user.id}`}
                  className="text-sm text-primary-600 hover:underline block text-center"
                >
                  View all listings by this seller
                </Link>
              </div>
            </div>
          </aside>
        </div>

        {/* ── Sticky mobile contact bar ──────────────── */}
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-3
                        flex items-center gap-3 lg:hidden z-40">
          <div className="flex-1 min-w-0">
            <p className="font-bold text-gray-900 truncate">{formattedPrice}</p>
            <p className="text-xs text-gray-500 truncate">{listing.title}</p>
          </div>
          {whatsappPhone && (
            <WhatsAppButton
              phone={whatsappPhone}
              listingTitle={listing.title}
              size="sm"
              trackingId={listing.id}
              className="flex-shrink-0"
            />
          )}
        </div>

        {/* Bottom padding for mobile sticky bar */}
        <div className="h-16 lg:hidden" />
      </main>
      <Footer />
    </>
  );
}
