import crypto from 'crypto';
import type { PaymentProvider, PaymentInitiateParams, PaymentInitiateResult, PaymentStatusResult } from './index';

// ── EcoCash (Paynow gateway) ─────────────────────────────────
// Paynow is Zimbabwe's primary payment gateway that aggregates
// EcoCash, OneMoney, and card payments.

export class EcoCashProvider implements PaymentProvider {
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
      throw new Error('Phone number is required for EcoCash payments.');
    }

    // Format phone for Paynow (remove +263 prefix, use 07X format)
    const formattedPhone = phone.replace(/^\+263/, '0');

    const payload = {
      id: this.integrationId,
      reference,
      amount: amount.toFixed(2),
      additionalinfo: description,
      authemail: '',
      phone: formattedPhone,
      method: 'ecocash',
      resulturl: `${process.env.APP_URL}/api/payments/webhook`,
      returnurl: `${process.env.APP_URL}/payments/success?ref=${reference}`,
      status: 'Message',
    };

    const hash = this.generateHash(payload);
    const formData = new URLSearchParams({ ...payload, hash });

    // In production, this calls Paynow API
    // In dev, we simulate the response
    if (process.env.NODE_ENV === 'development') {
      console.log('[EcoCash DEV] Simulating payment initiation:', { reference, amount, phone });
      return {
        gatewayRef: `ECOCASH-SIM-${Date.now()}`,
        ussdString: `*151*2*1*${formattedPhone}*${amount.toFixed(2)}#`,
        instructions: `Send ${amount.toFixed(2)} USD to ${formattedPhone} via EcoCash. Reference: ${reference}`,
        pollUrl: `${process.env.APP_URL}/api/payments/${reference}/status`,
      };
    }

    const response = await fetch(`${this.baseUrl}/interface/remotetransaction`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    const text = await response.text();
    const result = this.parsePaynowResponse(text);

    if (result.status.toLowerCase() !== 'ok') {
      throw new Error(`EcoCash initiation failed: ${result.error || result.status}`);
    }

    return {
      gatewayRef: result.paynowreference || reference,
      pollUrl: result.pollurl,
      ussdString: `Please check your phone for EcoCash payment prompt.`,
      instructions: `An EcoCash payment prompt has been sent to ${formattedPhone}. Please approve it.`,
    };
  }

  async checkStatus(gatewayRef: string): Promise<PaymentStatusResult> {
    if (process.env.NODE_ENV === 'development') {
      // In dev mode, simulate successful payment after 5 seconds
      return { status: 'completed', paidAt: new Date() };
    }

    // Poll Paynow for status
    const response = await fetch(
      `${this.baseUrl}/interface/remotetransaction/${gatewayRef}/status`
    );
    const text = await response.text();
    const result = this.parsePaynowResponse(text);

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
      failureReason: result.error,
    };
  }

  verifyWebhook(payload: string, signature: string): boolean {
    // Paynow webhooks include a hash in the POST body
    const params = new URLSearchParams(payload);
    const receivedHash = params.get('hash') || '';
    params.delete('hash');

    const paramsObj: Record<string, string> = {};
    params.forEach((v, k) => { paramsObj[k] = v; });

    const expectedHash = this.generateHash(paramsObj);
    return crypto.timingSafeEqual(
      Buffer.from(expectedHash.toLowerCase()),
      Buffer.from(receivedHash.toLowerCase())
    );
  }

  private generateHash(params: Record<string, string>): string {
    const values = Object.values(params).join('');
    const toHash = values + this.integrationKey;
    return crypto.createHash('sha512').update(toHash).digest('hex').toUpperCase();
  }

  private parsePaynowResponse(text: string): Record<string, string> {
    return Object.fromEntries(new URLSearchParams(text));
  }
}
