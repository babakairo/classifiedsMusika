import Stripe from 'stripe';
import type { PaymentProvider, PaymentInitiateParams, PaymentInitiateResult, PaymentStatusResult } from './index';

// ── Stripe (Visa/Mastercard, diaspora payments) ──────────────

export class StripeProvider implements PaymentProvider {
  private readonly stripe: Stripe;

  constructor() {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: '2024-06-20',
    });
  }

  async initiate(params: PaymentInitiateParams): Promise<PaymentInitiateResult> {
    const { amount, currency, reference, description, returnUrl } = params;

    // Convert to cents (Stripe uses smallest currency unit)
    const amountCents = Math.round(amount * 100);

    const paymentIntent = await this.stripe.paymentIntents.create({
      amount: amountCents,
      currency: currency.toLowerCase(),
      description,
      metadata: {
        reference,
        platform: 'zimclassifieds',
      },
      automatic_payment_methods: { enabled: true },
    });

    return {
      gatewayRef: paymentIntent.id,
      // Return client_secret to frontend so Stripe.js can confirm
      instructions: paymentIntent.client_secret || '',
    };
  }

  async checkStatus(gatewayRef: string): Promise<PaymentStatusResult> {
    const paymentIntent = await this.stripe.paymentIntents.retrieve(gatewayRef);

    const statusMap: Record<string, PaymentStatusResult['status']> = {
      succeeded: 'completed',
      processing: 'processing',
      requires_payment_method: 'pending',
      requires_confirmation: 'pending',
      requires_action: 'pending',
      canceled: 'failed',
    };

    return {
      status: statusMap[paymentIntent.status] || 'pending',
      paidAt: paymentIntent.status === 'succeeded'
        ? new Date(paymentIntent.created * 1000)
        : undefined,
    };
  }

  verifyWebhook(payload: string, signature: string): boolean {
    try {
      this.stripe.webhooks.constructEvent(
        payload,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET!
      );
      return true;
    } catch {
      return false;
    }
  }

  /** Create a Stripe PaymentIntent client secret for frontend confirmation */
  async createPaymentIntentSecret(
    amountUsd: number,
    reference: string,
    description: string
  ): Promise<{ clientSecret: string; intentId: string }> {
    const intent = await this.stripe.paymentIntents.create({
      amount: Math.round(amountUsd * 100),
      currency: 'usd',
      description,
      metadata: { reference },
      automatic_payment_methods: { enabled: true },
    });

    return {
      clientSecret: intent.client_secret!,
      intentId: intent.id,
    };
  }
}
