import { getStoredAuthToken } from '@/services/auth';

export type PowerUsageRecord = {
  power_usage_id: number;
  charger_id: number;
  charger_code?: string | null;
  power_kw: number;
  energy_kwh: number;
  recorded_at: string;
};

export type LoadAlertRecord = {
  alert_id: number;
  station_id: number;
  current_load_kw: number;
  capacity_limit_kw: string;
  alert_level: 'warning' | 'critical';
  alert_status: 'active' | 'acknowledged' | 'resolved' | 'dismissed';
  detected_at: string;
  acknowledged_at: string | null;
};

export type StationPowerData = {
  data: PowerUsageRecord[];
  current_load_kw: number;
  site_power_limit_kw: number | null;
  available_capacity_kw: number | null;
  last_recorded_at: string | null;
};

export type EnergyReport = {
  days: number;
  total_energy_kwh: number;
  peak_demand_kw: number;
  average_power_kw: number;
  reading_count: number;
  trend: { date: string; energy_kwh: number; peak_demand_kw: number }[];
  distribution: { charger_id: number; charger_code: string; energy_kwh: number }[];
  readings: PowerUsageRecord[];
};

type DataResponse<T> = { data: T };
type ErrorResponse = { message?: string; errors?: Record<string, string[]> };

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  if (!apiBaseUrl) throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  const token = await getStoredAuthToken();
  if (!token) throw new Error('Please sign in again to use Dynamic Load Management.');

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

  const payload = await response.json().catch(() => null) as (T & ErrorResponse) | null;
  if (!response.ok) {
    const firstValidationError = payload?.errors ? Object.values(payload.errors).flat()[0] : undefined;
    throw new Error(firstValidationError ?? payload?.message ?? 'The load-management request could not be completed.');
  }
  return payload as T;
}

export async function getStationPowerData(stationId: number): Promise<StationPowerData> {
  return request<StationPowerData>(`stations/${stationId}/power-usage`);
}

export async function getLoadAlerts(stationId: number): Promise<LoadAlertRecord[]> {
  const response = await request<DataResponse<LoadAlertRecord[]>>(`stations/${stationId}/load-alerts`);
  return response.data;
}

export async function getEnergyReport(stationId: number, days: number): Promise<EnergyReport> {
  const response = await request<DataResponse<EnergyReport>>(`stations/${stationId}/energy-report?days=${days}`);
  return response.data;
}

export async function recordPowerReading(chargerId: number, powerKw: number, energyKwh: number): Promise<void> {
  await request<DataResponse<PowerUsageRecord>>(`chargers/${chargerId}/power-usage`, 'POST', {
    power_kw: powerKw,
    energy_kwh: energyKwh,
  });
}

export async function acknowledgeLoadAlert(alertId: number): Promise<LoadAlertRecord> {
  const response = await request<DataResponse<LoadAlertRecord>>(`load-alerts/${alertId}/acknowledge`, 'PATCH', {});
  return response.data;
}

export async function dismissLoadAlert(alertId: number): Promise<LoadAlertRecord> {
  const response = await request<DataResponse<LoadAlertRecord>>(`load-alerts/${alertId}/dismiss`, 'PATCH', {});
  return response.data;
}
