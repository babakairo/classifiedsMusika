// ── Type-safe API client for frontend ────────────────────────
// Handles auth headers, token refresh, and error normalization.

import { getMemoryToken } from '@/contexts/AuthContext';

interface ApiOptions extends RequestInit {
  skipAuth?: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    perPage: number;
    total: number;
    totalPages: number;
  };
  error?: {
    code: string;
    message: string;
    fields?: { field: string; message: string }[];
  };
}

export class ApiError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
    public fields?: { field: string; message: string }[]
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  endpoint: string,
  options: ApiOptions = {}
): Promise<ApiResponse<T>> {
  const { skipAuth = false, ...fetchOptions } = options;

  const headers = new Headers(fetchOptions.headers);

  // Attach auth token if available
  if (!skipAuth) {
    const token = getMemoryToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  if (!headers.has('Content-Type') && !(fetchOptions.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`/api${endpoint}`, {
    ...fetchOptions,
    headers,
    credentials: 'include', // Send cookies for refresh token
  });

  const json = await response.json();

  if (!response.ok || !json.success) {
    throw new ApiError(
      json.error?.code || 'UNKNOWN',
      json.error?.message || 'An error occurred',
      response.status,
      json.error?.fields
    );
  }

  return json;
}

// ── Auth ─────────────────────────────────────────────────────

export const authApi = {
  sendOtp: (phone: string) =>
    request('/auth/send-otp', { method: 'POST', body: JSON.stringify({ phone }), skipAuth: true }),

  verifyOtp: (phone: string, otp: string) =>
    request<{ accessToken: string; user: any; isNewUser: boolean }>(
      '/auth/verify-otp',
      { method: 'POST', body: JSON.stringify({ phone, otp }), skipAuth: true }
    ),

  refresh: () =>
    request<{ accessToken: string }>('/auth/refresh', { method: 'POST', skipAuth: true }),

  logout: () =>
    request('/auth/logout', { method: 'POST' }),
};

// ── Listings ──────────────────────────────────────────────────

export const listingsApi = {
  list: (params: Record<string, string | number | undefined> = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined) query.set(k, String(v));
    });
    return request<any[]>(`/listings?${query.toString()}`);
  },

  get: (id: string) =>
    request<any>(`/listings/${id}`),

  create: (data: unknown) =>
    request<{ id: string; slug: string; status: string }>(
      '/listings',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  update: (id: string, data: unknown) =>
    request(`/listings/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id: string) =>
    request(`/listings/${id}`, { method: 'DELETE' }),

  boost: (id: string, data: unknown) =>
    request<any>(`/listings/${id}/boost`, { method: 'POST', body: JSON.stringify(data) }),

  report: (id: string, data: unknown) =>
    request(`/listings/${id}/report`, { method: 'POST', body: JSON.stringify(data) }),
};

// ── Upload ────────────────────────────────────────────────────

export const uploadApi = {
  images: (files: File[]) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('images', file));
    return request<{ url: string; thumbnailUrl: string; key: string }[]>(
      '/upload',
      { method: 'POST', body: formData }
    );
  },
};

// ── Categories ────────────────────────────────────────────────

export const categoriesApi = {
  list: () => request<any[]>('/categories'),
};
