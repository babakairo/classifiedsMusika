'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'next/navigation';

export default function Header() {
  const { user, isAuthenticated, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/search?query=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
      {/* Top bar */}
      <div className="container-page">
        <div className="flex items-center gap-3 h-14">
          {/* Logo */}
          <Link href="/" className="flex-shrink-0 flex items-center gap-2">
            <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
              <span className="text-white font-bold text-sm">Z</span>
            </div>
            <span className="font-bold text-gray-900 text-lg hidden sm:block">
              Zim<span className="text-primary-600">Classifieds</span>
            </span>
          </Link>

          {/* Search bar — grows to fill space */}
          <form onSubmit={handleSearch} className="flex-1 flex">
            <div className="relative flex-1">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search anything in Zimbabwe..."
                className="w-full pl-4 pr-12 py-2 border border-gray-300 rounded-l-lg
                           text-sm bg-white focus:outline-none focus:border-primary-500
                           min-h-[40px]"
                aria-label="Search listings"
              />
            </div>
            <button
              type="submit"
              className="bg-primary-600 text-white px-4 py-2 rounded-r-lg
                         hover:bg-primary-700 transition-colors flex-shrink-0
                         min-h-[40px] min-w-[44px] flex items-center justify-center"
              aria-label="Search"
            >
              {/* Search icon */}
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </button>
          </form>

          {/* Right side actions */}
          <div className="flex items-center gap-2 flex-shrink-0">
            {/* Post Ad CTA — always visible */}
            <Link
              href="/listings/create"
              className="btn-primary py-2 px-3 text-sm hidden xs:flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span className="hidden sm:inline">Post Free Ad</span>
              <span className="sm:hidden">Post</span>
            </Link>

            {/* Auth */}
            {isAuthenticated ? (
              <div className="relative">
                <button
                  onClick={() => setMenuOpen(!menuOpen)}
                  className="flex items-center gap-1 p-2 rounded-lg hover:bg-gray-100
                             transition-colors min-h-[44px] min-w-[44px]"
                  aria-label="Account menu"
                >
                  <div className="w-7 h-7 bg-primary-100 rounded-full flex items-center justify-center">
                    <span className="text-primary-700 font-bold text-xs">
                      {(user?.displayName || user?.phone || 'U')[0].toUpperCase()}
                    </span>
                  </div>
                </button>

                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-lg shadow-lg
                                    border border-gray-100 z-20 py-1">
                      <div className="px-4 py-2 border-b border-gray-100">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {user?.displayName || 'My Account'}
                        </p>
                        <p className="text-xs text-gray-500 truncate">{user?.phone}</p>
                      </div>

                      <Link href="/dashboard" onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700
                                   hover:bg-gray-50 transition-colors">
                        My Listings
                      </Link>

                      <Link href="/dashboard/saved" onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 px-4 py-2 text-sm text-gray-700
                                   hover:bg-gray-50 transition-colors">
                        Saved Ads
                      </Link>

                      {(user?.role === 'ADMIN' || user?.role === 'MODERATOR') && (
                        <Link href="/admin" onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2 px-4 py-2 text-sm text-primary-700
                                     hover:bg-primary-50 transition-colors font-medium">
                          Admin Panel
                        </Link>
                      )}

                      <button
                        onClick={() => { logout(); setMenuOpen(false); }}
                        className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600
                                   hover:bg-red-50 transition-colors"
                      >
                        Sign Out
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="btn-secondary py-2 px-3 text-sm"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Mobile post button — full width below header on mobile */}
      <div className="xs:hidden border-t border-gray-100 px-4 py-2">
        <Link href="/listings/create" className="btn-primary w-full text-center text-sm py-2">
          + Post Free Ad
        </Link>
      </div>
    </header>
  );
}
