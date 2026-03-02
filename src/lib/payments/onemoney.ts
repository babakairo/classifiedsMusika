import type { PaymentProvider, PaymentInitiateParams, PaymentInitiateResult, PaymentStatusResult } from './index';

// ── OneMoney (NetOne) via Paynow ─────────────────────────────
// OneMoney uses the same Paynow gateway as EcoCash — only the
// method parameter changes.

export class OneMoneyProvider implements PaymentProvider {
  private readonly integrationId: string;
  private readonly integrationKey: string;
  private readonly baseUrl: string;

  constructor() {
    this.integrationId = process.env.PAYNOW_INTEGRATION_ID!;
    this.integrationKey = process.env.PAYNOW_INTEGRATION_KEY!;
    this.baseUrl = process.env.PAYNOW_BASE_URL || 'https://www.paynow.co.zw';
  }

  async initiate(params: PaymentInitiateParams): Promise<PaymentInitiateResult> {
    const { amount, reference, phone, description } = params;

    if (!phone) {
      throw new Error('Phone number is required for OneMoney payments.');
    }

    // OneMoney numbers start with 071 in Zimbabwe
    const formattedPhone = phone.replace(/^\+263/, '0');

    const payload = {
      id: this.integrationId,
      reference,
      amount: amount.toFixed(2),
      additionalinfo: description,
      phone: formattedPhone,
      method: 'onemoney', // Different from EcoCash
      resulturl: `${process.env.APP_URL}/api/payments/webhook`,
      returnurl: `${process.env.APP_URL}/payments/success?ref=${reference}`,
      status: 'Message',
    };

    if (process.env.NODE_ENV === 'development') {
      console.log('[OneMoney DEV] Simulating payment initiation:', { reference, amount, phone });
      return {
        gatewayRef: `ONEMONEY-SIM-${Date.now()}`,
        instructions: `Please approve the OneMoney payment of $${amount.toFixed(2)} on your NetOne phone. Reference: ${reference}`,
        pollUrl: `${process.env.APP_URL}/api/payments/${reference}/status`,
      };
    }

    const formData = new URLSearchParams(payload);
    const response = await fetch(`${this.baseUrl}/interface/remotetransaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    const text = await response.text();
    const result = Object.fromEntries(new URLSearchParams(text));

    if (result.status?.toLowerCase() !== 'ok') {
      throw new Error(`OneMoney initiation failed: ${result.error || result.status}`);
    }

    return {
      gatewayRef: result.paynowreference || reference,
      pollUrl: result.pollurl,
      instructions: `An OneMoney payment prompt has been sent to ${formattedPhone}.`,
    };
  }

  async checkStatus(gatewayRef: string): Promise<PaymentStatusResult> {
    if (process.env.NODE_ENV === 'development') {
      return { status: 'completed', paidAt: new Date() };
    }

    const response = await fetch(
      `${this.baseUrl}/interface/remotetransaction/${gatewayRef}/status`
    );
    const text = await response.text();
    const result = Object.fromEntries(new URLSearchParams(text));

    const statusMap: Record<string, PaymentStatusResult['status']> = {
      paid: 'completed',
      awaiting_delivery: 'processing',
      created: 'pending',
      sent: 'pending',
      cancelled: 'failed',
      failed: 'failed',
    };

    return {
      status: statusMap[result.status?.toLowerCase()] || 'pending',
      paidAt: result.status?.toLowerCase() === 'paid' ? new Date() : undefined,
    };
  }

  verifyWebhook(payload: string, signature: string): boolean {
    // Same hash verification as EcoCash (Paynow handles both)
    const { EcoCashProvider } = require('./ecocash');
    const ecocash = new EcoCashProvider();
    return ecocash.verifyWebhook(payload, signature);
  }
}
