import { getStoredAuthToken } from '@/services/auth';

export type ChargingSession = {
  id: number;
  status: string;
  started_at: string;
  ended_at: string | null;
  energy_kwh: number;
  has_payment: boolean;
  charger: { id: number; code: string; connector_type: string } | null;
  station: { id: number; name: string; address: string; tariff_per_kwh: number } | null;
};

type SessionListResponse = { data: ChargingSession[] };
type SessionResponse = { data: ChargingSession };
type ApiErrorResponse = { message?: string; errors?: Record<string, string[]> };

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

export async function getChargingSessions(status: 'active' | 'completed' | null): Promise<ChargingSession[]> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to view charging sessions.');
  }

  const query = status ? `?status=${status}` : '';
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/charging-sessions${query}`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Could not reach Laravel. Check that the backend server is running.');
  }

  const payload = (await response.json().catch(() => null)) as (SessionListResponse & ApiErrorResponse) | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? 'Could not load charging sessions.');
  }
  if (!payload?.data) {
    throw new Error('Laravel returned an incomplete charging session response.');
  }

  return payload.data;
}

export type PaymentMethod = 'fpx' | 'card' | 'stripe_checkout';

export type PaymentRecord = {
  id: number;
  reference: string;
  amount: number;
  rate_per_kwh: number;
  currency: 'MYR';
  payment_method: PaymentMethod;
  status: 'pending' | 'paid' | 'failed' | 'legacy_test';
  created_at: string;
  session: {
    id: number;
    energy_kwh: number;
    started_at: string;
    ended_at: string | null;
    charger_code: string | null;
    station_name: string | null;
  } | null;
};

export type RefundStatus = 'pending' | 'processing' | 'processed' | 'failed' | 'legacy_test';
export type RefundReason = 'duplicate' | 'session_issue' | 'overcharged' | 'other';

export type RefundRecord = {
  id: number;
  payment_id: number;
  amount: number;
  reason: RefundReason;
  remarks: string | null;
  status: RefundStatus;
  created_at: string;
  payment: {
    reference: string;
    amount: number;
    payment_method: PaymentMethod;
    station_name: string | null;
    charger_code: string | null;
    session_id: number | null;
  } | null;
};

export async function getPayments(): Promise<PaymentRecord[]> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to view payments.');
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/payments`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Could not reach Laravel. Check that the backend server is running.');
  }

  const payload = (await response.json().catch(() => null)) as ({ data: PaymentRecord[] } & ApiErrorResponse) | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? 'Could not load payment records.');
  }
  if (!payload?.data) {
    throw new Error('Laravel returned an incomplete payment response.');
  }
  return payload.data;
}

export async function getRefunds(): Promise<RefundRecord[]> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to view refunds.');
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/refunds`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Could not reach Laravel. Check that the backend server is running.');
  }

  const payload = (await response.json().catch(() => null)) as ({ data: RefundRecord[] } & ApiErrorResponse) | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? 'Could not load refund records.');
  }
  if (!payload?.data) {
    throw new Error('Laravel returned an incomplete refund response.');
  }
  return payload.data;
}

async function postSessionAction<T>(path: string, body?: Record<string, number | string>, method: 'POST' | 'GET' = 'POST'): Promise<T> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to manage charging sessions.');
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Could not reach Laravel. Check that the backend server is running.');
  }

  const payload = (await response.json().catch(() => null)) as (T & ApiErrorResponse) | null;
  if (!response.ok) {
    const validationMessage = payload?.errors ? Object.values(payload.errors).flat()[0] : undefined;
    throw new Error(validationMessage ?? payload?.message ?? 'The charging session action could not be completed.');
  }
  return payload as T;
}

export async function startChargingSession(chargerId: number): Promise<ChargingSession> {
  const response = await postSessionAction<SessionResponse>(`chargers/${chargerId}/charging-sessions`);
  return response.data;
}

export async function endChargingSession(sessionId: number, energyKwh: number): Promise<ChargingSession> {
  const response = await postSessionAction<SessionResponse>(`charging-sessions/${sessionId}/end`, { energy_kwh: energyKwh });
  return response.data;
}

export async function createPaymentRecord(sessionId: number, appReturnUrl: string): Promise<{ payment: PaymentRecord; checkoutUrl: string }> {
  const response = await postSessionAction<{ data: PaymentRecord; checkout_url: string }>(`charging-sessions/${sessionId}/payments`, {
    app_return_url: appReturnUrl,
  });
  if (!response.data || !response.checkout_url) throw new Error('Laravel returned an incomplete checkout response.');
  return { payment: response.data, checkoutUrl: response.checkout_url };
}

export async function refreshPaymentStatus(paymentId: number): Promise<PaymentRecord> {
  const response = await postSessionAction<{ data: PaymentRecord }>(`payments/${paymentId}/status`, undefined, 'GET');
  return response.data;
}

export async function createRefundRequest(
  paymentId: number,
  amount: number,
  reason: RefundReason,
  remarks: string,
): Promise<RefundRecord> {
  const response = await postSessionAction<{ data: RefundRecord }>(`payments/${paymentId}/refunds`, {
    amount,
    reason,
    remarks,
  });
  return response.data;
}

export async function completeRefund(refundId: number): Promise<RefundRecord> {
  const response = await postSessionAction<{ data: RefundRecord }>(`refunds/${refundId}/complete`);
  return response.data;
}

export async function refreshRefundStatus(refundId: number): Promise<RefundRecord> {
  const response = await postSessionAction<{ data: RefundRecord }>(`refunds/${refundId}/status`, undefined, 'GET');
  return response.data;
}
