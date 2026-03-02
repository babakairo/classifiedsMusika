import Link from 'next/link';

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-gray-900 text-gray-400 mt-12">
      <div className="container-page py-8">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-6">
          {/* Brand */}
          <div className="col-span-2 sm:col-span-1">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">Z</span>
              </div>
              <span className="text-white font-bold">ZimClassifieds</span>
            </div>
            <p className="text-xs leading-relaxed">
              Zimbabwe&apos;s most trusted online marketplace. Buy, sell, rent and find anything locally.
            </p>
            <p className="text-xs mt-2">Made in Zimbabwe 🇿🇼</p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-white text-sm font-medium mb-3">Categories</h3>
            <ul className="space-y-1.5 text-xs">
              {[
                { label: 'Property', href: '/category/property' },
                { label: 'Vehicles', href: '/category/vehicles' },
                { label: 'Electronics', href: '/category/electronics' },
                { label: 'Jobs', href: '/category/jobs' },
                { label: 'Services', href: '/category/services' },
              ].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-white transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Cities */}
          <div>
            <h3 className="text-white text-sm font-medium mb-3">Popular Cities</h3>
            <ul className="space-y-1.5 text-xs">
              {['Harare', 'Bulawayo', 'Mutare', 'Gweru', 'Masvingo', 'Kwekwe'].map((city) => (
                <li key={city}>
                  <Link
                    href={`/search?locationSlug=${city.toLowerCase()}`}
                    className="hover:text-white transition-colors"
                  >
                    {city}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Help */}
          <div>
            <h3 className="text-white text-sm font-medium mb-3">Help & Info</h3>
            <ul className="space-y-1.5 text-xs">
              {[
                { label: 'Post a Free Ad', href: '/listings/create' },
                { label: 'Safety Tips', href: '/safety' },
                { label: 'About Us', href: '/about' },
                { label: 'Contact', href: '/contact' },
                { label: 'Terms of Service', href: '/terms' },
                { label: 'Privacy Policy', href: '/privacy' },
              ].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-white transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="border-t border-gray-800 pt-4 flex flex-col sm:flex-row items-center
                        justify-between gap-2">
          <p className="text-xs">
            © {currentYear} ZimClassifieds. All rights reserved.
          </p>
          <div className="flex items-center gap-4 text-xs">
            <span>🔒 Secure Platform</span>
            <span>📱 Mobile Friendly</span>
            <span>💬 WhatsApp Ready</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
