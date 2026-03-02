'use client';

import { useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';
import { authApi, ApiError } from '@/lib/api-client';

type LoginStep = 'phone' | 'otp';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = searchParams.get('redirect') || '/';

  const [step, setStep] = useState<LoginStep>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // ── Send OTP ───────────────────────────────────────────────

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Format phone
    const cleanPhone = phone.trim().replace(/\s/g, '');
    const formatted = cleanPhone.startsWith('0')
      ? '+263' + cleanPhone.slice(1)
      : cleanPhone.startsWith('+263')
      ? cleanPhone
      : '+263' + cleanPhone;

    if (!/^\+263[0-9]{9}$/.test(formatted)) {
      setError('Enter a valid Zimbabwe phone number (e.g. 0771234567)');
      return;
    }

    setIsLoading(true);
    try {
      await authApi.sendOtp(formatted);
      setPhone(formatted);
      setStep('otp');

      // 60-second countdown for resend
      setCountdown(60);
      const interval = setInterval(() => {
        setCountdown((c) => {
          if (c <= 1) { clearInterval(interval); return 0; }
          return c - 1;
        });
      }, 1000);

      // Focus first OTP input
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send OTP. Try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Verify OTP ─────────────────────────────────────────────

  const handleVerifyOtp = async (otpValue = otp.join('')) => {
    if (otpValue.length !== 6) return;
    setError(null);
    setIsLoading(true);

    try {
      const result = await authApi.verifyOtp(phone, otpValue);
      const { accessToken, user } = result.data;

      login(user, accessToken);

      if (result.data.isNewUser) {
        router.push('/onboarding');
      } else {
        router.push(redirectTo);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Invalid code. Please try again.');
      // Clear OTP fields on error
      setOtp(['', '', '', '', '', '']);
      otpRefs.current[0]?.focus();
    } finally {
      setIsLoading(false);
    }
  };

  // ── OTP input handling ─────────────────────────────────────

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value.slice(-1); // Take last digit if pasting
    setOtp(newOtp);

    // Auto-advance to next input
    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
    if (newOtp.every((d) => d) && newOtp.join('').length === 6) {
      handleVerifyOtp(newOtp.join(''));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      setOtp(pasted.split(''));
      handleVerifyOtp(pasted);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-primary-600 text-white px-4 py-4">
        <Link href="/" className="flex items-center gap-2 w-fit">
          <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
            <span className="font-bold text-sm">Z</span>
          </div>
          <span className="font-bold text-lg">ZimClassifieds</span>
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-sm">
          {step === 'phone' ? (
            /* ── Phone entry ── */
            <div className="card p-6">
              <h1 className="text-xl font-bold text-gray-900 mb-1">Sign In / Register</h1>
              <p className="text-sm text-gray-500 mb-6">
                Enter your Zimbabwe phone number to receive a verification code
              </p>

              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Phone Number
                  </label>
                  <div className="flex">
                    <span className="inline-flex items-center px-3 bg-gray-100 border border-r-0
                                     border-gray-300 rounded-l-lg text-sm text-gray-600 font-medium">
                      🇿🇼 +263
                    </span>
                    <input
                      type="tel"
                      value={phone.replace(/^\+263/, '').replace(/^263/, '')}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="771 234 567"
                      className="form-input rounded-l-none"
                      autoFocus
                      required
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    EcoCash, OneMoney, and Telecel numbers supported
                  </p>
                </div>

                {error && (
                  <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn-primary w-full"
                >
                  {isLoading ? 'Sending code...' : 'Send Verification Code'}
                </button>
              </form>

              <p className="text-xs text-gray-400 text-center mt-4">
                By continuing, you agree to our{' '}
                <Link href="/terms" className="underline">Terms of Service</Link>
              </p>
            </div>
          ) : (
            /* ── OTP entry ── */
            <div className="card p-6">
              <h1 className="text-xl font-bold text-gray-900 mb-1">Enter Verification Code</h1>
              <p className="text-sm text-gray-500 mb-1">
                We sent a 6-digit code to
              </p>
              <p className="text-sm font-bold text-gray-900 mb-6">{phone}</p>

              {/* OTP inputs */}
              <div className="flex gap-2 justify-center mb-4">
                {otp.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { otpRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    pattern="\d"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(i, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(i, e)}
                    onPaste={i === 0 ? handleOtpPaste : undefined}
                    className="w-11 h-14 text-center text-2xl font-bold border-2 border-gray-300
                               rounded-xl focus:outline-none focus:border-primary-500
                               transition-colors bg-white"
                    aria-label={`OTP digit ${i + 1}`}
                  />
                ))}
              </div>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg mb-4 text-center">
                  {error}
                </p>
              )}

              {isLoading && (
                <p className="text-sm text-primary-600 text-center mb-4">Verifying...</p>
              )}

              <button
                onClick={() => handleVerifyOtp()}
                disabled={otp.join('').length !== 6 || isLoading}
                className="btn-primary w-full mb-4"
              >
                Verify Code
              </button>

              <div className="text-center">
                {countdown > 0 ? (
                  <p className="text-sm text-gray-500">
                    Resend code in <span className="font-bold">{countdown}s</span>
                  </p>
                ) : (
                  <button
                    onClick={() => { setStep('phone'); setOtp(['', '', '', '', '', '']); }}
                    className="text-sm text-primary-600 hover:underline"
                  >
                    ← Change number or resend code
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
