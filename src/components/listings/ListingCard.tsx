import Image from 'next/image';
import Link from 'next/link';
import { WhatsAppButton } from './WhatsAppButton';

interface ListingCardProps {
  listing: {
    id: string;
    slug: string;
    title: string;
    price: number | null;
    priceCurrency: string;
    priceNegotiable: boolean;
    isFeatured: boolean;
    isUrgent: boolean;
    contactWhatsapp: string | null;
    contactPhone: string | null;
    showPhone: boolean;
    viewCount: number;
    createdAt: string | Date;
    images: { thumbnailUrl?: string | null; url: string }[];
    category: { name: string; slug: string };
    location: { name: string; slug: string };
    user: { displayName: string | null; isVerified: boolean };
  };
  compact?: boolean;
}

export function ListingCard({ listing, compact = false }: ListingCardProps) {
  const primaryImage = listing.images[0];
  const imageUrl = primaryImage?.thumbnailUrl || primaryImage?.url;

  const formattedPrice =
    listing.price !== null
      ? new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: listing.priceCurrency === 'ZIG' ? 'USD' : 'USD',
          maximumFractionDigits: 0,
        })
          .format(listing.price)
          .replace('US$', listing.priceCurrency === 'ZIG' ? 'ZIG ' : '$')
      : 'Price on request';

  const timeAgo = formatTimeAgo(new Date(listing.createdAt));

  // Generate WhatsApp URL
  const whatsappPhone = listing.contactWhatsapp || listing.contactPhone;

  return (
    <article className="listing-card flex flex-col overflow-hidden group">
      {/* Image */}
      <Link href={`/listings/${listing.slug}`} className="relative block aspect-[4/3] bg-gray-100 overflow-hidden">
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={listing.title}
            fill
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
            className="object-cover group-hover:scale-105 transition-transform duration-300"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gray-200">
            <svg className="w-12 h-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14" />
            </svg>
          </div>
        )}

        {/* Badges */}
        <div className="absolute top-2 left-2 flex flex-col gap-1">
          {listing.isFeatured && (
            <span className="badge-featured">⭐ Featured</span>
          )}
          {listing.isUrgent && (
            <span className="badge-urgent">🔥 Urgent</span>
          )}
        </div>
      </Link>

      {/* Content */}
      <div className="flex flex-col flex-1 p-3">
        {/* Price */}
        <div className="flex items-baseline gap-1 mb-1">
          <span className="text-lg font-bold text-gray-900">{formattedPrice}</span>
          {listing.priceNegotiable && (
            <span className="text-xs text-gray-500">(nego.)</span>
          )}
        </div>

        {/* Title */}
        <Link href={`/listings/${listing.slug}`} className="mb-1">
          <h3 className="text-sm font-medium text-gray-800 line-clamp-2 hover:text-primary-600 transition-colors">
            {listing.title}
          </h3>
        </Link>

        {/* Location */}
        <Link
          href={`/search?locationId=${listing.location.slug}`}
          className="text-xs text-gray-500 hover:text-primary-600 flex items-center gap-1 mb-2"
        >
          <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
          </svg>
          <span className="truncate">{listing.location.name}</span>
        </Link>

        {/* Footer: verified badge + time */}
        <div className="flex items-center justify-between mt-auto pt-2 border-t border-gray-100">
          <div className="flex items-center gap-1">
            {listing.user.isVerified && (
              <span className="text-primary-600 text-xs flex items-center gap-0.5">
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                    clipRule="evenodd" />
                </svg>
                Verified
              </span>
            )}
          </div>
          <span className="text-xs text-gray-400">{timeAgo}</span>
        </div>

        {/* WhatsApp CTA — only if compact is false */}
        {!compact && whatsappPhone && (
          <div className="mt-2">
            <WhatsAppButton
              phone={whatsappPhone}
              listingTitle={listing.title}
              size="sm"
              trackingId={listing.id}
            />
          </div>
        )}
      </div>
    </article>
  );
}

function formatTimeAgo(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return date.toLocaleDateString('en-ZW', { day: 'numeric', month: 'short' });
}
