import { getStoredAuthToken } from '@/services/auth';

export type StationStatus = 'active' | 'inactive' | 'maintenance';

export type Station = {
  id: number;
  operator_id: number | null;
  name: string;
  station_name: string;
  location: string;
  address: string;
  max_capacity_kw: number;
  station_type: string;
  is_active: boolean;
  charger_count: number;
  site_power_limit_kw: number | null;
  tariff_per_kwh: number;
  status: StationStatus;
};

export type StationInput = Omit<Station, 'id' | 'station_id' | 'station_name' | 'operator_id' | 'site_power_limit_kw' | 'is_active'> & { site_power_limit_kw?: number | null };

type StationListResponse = {
  data: Station[];
};

type StationResponse = {
  data: Station;
  message?: string;
};

type ApiErrorResponse = {
  message?: string;
  errors?: Record<string, string[]>;
};

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

async function stationRequest<T>(path: string, method = 'GET', body?: object): Promise<T> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to manage charging stations.');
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

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => null)) as (T & ApiErrorResponse) | null;
  if (!response.ok) {
    const firstValidationError = payload?.errors
      ? Object.values(payload.errors).flat()[0]
      : undefined;
    throw new Error(firstValidationError ?? payload?.message ?? 'The station request could not be completed.');
  }

  return payload as T;
}

export async function getStations(): Promise<Station[]> {
  const response = await stationRequest<StationListResponse>('stations');
  return response.data;
}

export async function getStation(id: number): Promise<Station> {
  const response = await stationRequest<StationResponse>(`stations/${id}`);
  return response.data;
}

export async function createStation(input: StationInput): Promise<Station> {
  const response = await stationRequest<StationResponse>('stations', 'POST', input);
  return response.data;
}

export async function updateStation(id: number, input: StationInput): Promise<Station> {
  const response = await stationRequest<StationResponse>(`stations/${id}`, 'PUT', input);
  return response.data;
}

export async function updateStationPowerLimit(id: number, sitePowerLimitKw: number | null): Promise<Station> {
  const response = await stationRequest<StationResponse>(`stations/${id}`, 'PATCH', { site_power_limit_kw: sitePowerLimitKw });
  return response.data;
}

export async function deleteStation(id: number): Promise<void> {
  await stationRequest<void>(`stations/${id}`, 'DELETE');
}
