// ── Payment Abstraction Layer ────────────────────────────────
// All payment providers implement the same interface.
// Switch providers without changing business logic.

export interface PaymentInitiateParams {
  amount: number;          // in USD cents or ZIG cents
  currency: 'USD' | 'ZIG';
  reference: string;       // Your internal payment ID
  phone?: string;          // For mobile money (EcoCash/OneMoney)
  email?: string;          // For Stripe/card
  description: string;
  returnUrl?: string;      // Redirect after payment (for card payments)
}

export interface PaymentInitiateResult {
  gatewayRef: string;       // Gateway's transaction ID
  redirectUrl?: string;     // For card payments — redirect user here
  ussdString?: string;      // For EcoCash push (displayed to user)
  instructions?: string;    // Human-readable payment instructions
  pollUrl?: string;         // URL to poll for status
}

export interface PaymentStatusResult {
  status: 'pending' | 'processing' | 'completed' | 'failed';
  paidAt?: Date;
  failureReason?: string;
}

export interface PaymentProvider {
  initiate(params: PaymentInitiateParams): Promise<PaymentInitiateResult>;
  checkStatus(gatewayRef: string): Promise<PaymentStatusResult>;
  verifyWebhook(payload: string, signature: string): boolean;
}

// ── Product catalog ──────────────────────────────────────────

export const PAYMENT_PRODUCTS = {
  featured_7d: {
    name: 'Featured Listing (7 days)',
    price: 3.00,
    currency: 'USD' as const,
    durationDays: 7,
    description: 'Your listing appears at the top of search results for 7 days.',
  },
  urgent_badge: {
    name: 'Urgent Badge (7 days)',
    price: 2.00,
    currency: 'USD' as const,
    durationDays: 7,
    description: 'Add an urgent badge to make your listing stand out.',
  },
  featured_urgent_combo: {
    name: 'Featured + Urgent (7 days)',
    price: 4.50,
    currency: 'USD' as const,
    durationDays: 7,
    description: 'Best visibility: top placement + urgent badge.',
  },
  bump_top: {
    name: 'Bump to Top',
    price: 1.00,
    currency: 'USD' as const,
    durationDays: 0, // One-time
    description: 'Refresh your listing to the top of the list.',
  },
  top_search: {
    name: 'Top of Search (3 days)',
    price: 5.00,
    currency: 'USD' as const,
    durationDays: 3,
    description: 'Pinned to the #1 position in search results.',
  },
} as const;

export type ProductType = keyof typeof PAYMENT_PRODUCTS;

// ── Factory — get provider by gateway name ───────────────────

export async function getPaymentProvider(gateway: string): Promise<PaymentProvider> {
  switch (gateway.toLowerCase()) {
    case 'ecocash': {
      const { EcoCashProvider } = await import('./ecocash');
      return new EcoCashProvider();
    }
    case 'onemoney': {
      const { OneMoneyProvider } = await import('./onemoney');
      return new OneMoneyProvider();
    }
    case 'stripe': {
      const { StripeProvider } = await import('./stripe');
      return new StripeProvider();
    }
    default:
      throw new Error(`Unknown payment gateway: ${gateway}`);
  }
}
