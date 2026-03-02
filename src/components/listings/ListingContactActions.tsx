'use client';

import { useState } from 'react';
import { WhatsAppButton } from './WhatsAppButton';

interface ListingContactActionsProps {
  listingId: string;
  listingTitle: string;
  whatsappPhone: string | null;
  contactPhone: string | null;
  showPhone: boolean;
}

export function ListingContactActions({
  listingId,
  listingTitle,
  whatsappPhone,
  contactPhone,
  showPhone,
}: ListingContactActionsProps) {
  const [reported, setReported] = useState(false);
  const [reporting, setReporting] = useState(false);

  function trackPhoneClick() {
    fetch(`/api/listings/${listingId}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: 'phone' }),
    }).catch(() => {});
  }

  async function handleReport() {
    if (reported || reporting) return;
    setReporting(true);
    try {
      await fetch(`/api/listings/${listingId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'SPAM' }),
      });
      setReported(true);
    } catch {
      // ignore
    } finally {
      setReporting(false);
    }
  }

  return (
    <>
      {/* Contact buttons */}
      <div className="space-y-3">
        {whatsappPhone && (
          <WhatsAppButton
            phone={whatsappPhone}
            listingTitle={listingTitle}
            size="lg"
            trackingId={listingId}
            className="w-full"
          />
        )}

        {showPhone && contactPhone && (
          <a
            href={`tel:${contactPhone}`}
            className="btn-secondary w-full flex items-center justify-center gap-2 text-sm"
            onClick={trackPhoneClick}
          >
            📞 Call: {contactPhone}
          </a>
        )}
      </div>

      {/* Report button */}
      <button
        onClick={handleReport}
        disabled={reported || reporting}
        className="mt-2 text-xs text-gray-400 hover:text-red-500 flex items-center gap-1
                   mx-auto disabled:opacity-50 disabled:cursor-default"
      >
        {reported ? '✓ Reported — thank you' : '🚩 Report this listing'}
      </button>
    </>
  );
}

/** Inline report button used inside the safety tips section */
export function ReportInlineButton({ listingId }: { listingId: string }) {
  const [reported, setReported] = useState(false);

  async function handleReport() {
    if (reported) return;
    try {
      await fetch(`/api/listings/${listingId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'SCAM' }),
      });
      setReported(true);
    } catch {
      // ignore
    }
  }

  return (
    <button
      onClick={handleReport}
      className="text-red-600 hover:underline disabled:opacity-60"
      disabled={reported}
    >
      {reported ? 'Reported — thank you' : 'Report this listing if it seems suspicious'}
    </button>
  );
}
