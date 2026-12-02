import { getStoredAuthToken } from '@/services/auth';

export type DashboardSummary = {
  locations: number;
  available_chargers: number;
  active_sessions: number;
  energy_today_kwh: number;
};

type DashboardSummaryResponse = {
  data: DashboardSummary;
};

type ApiErrorResponse = {
  message?: string;
};

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

export async function getDashboardSummary(): Promise<DashboardSummary> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to view the dashboard.');
  }

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/dashboard/summary`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error('Could not reach Laravel. Check that the backend server is running.');
  }

  const payload = (await response.json().catch(() => null)) as (DashboardSummaryResponse & ApiErrorResponse) | null;
  if (!response.ok) {
    throw new Error(payload?.message ?? 'Could not load dashboard data.');
  }

  if (!payload?.data) {
    throw new Error('Laravel returned an incomplete dashboard response.');
  }

  return payload.data;
}
