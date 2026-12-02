import { getStoredAuthToken } from '@/services/auth';

export type ConnectorType = 'CCS2' | 'Type 2' | 'CHAdeMO' | 'GB/T' | 'Other';
export type ChargerStatus = 'available' | 'charging' | 'offline' | 'maintenance';
export type ChargerPriority = 'high' | 'medium' | 'low';

export type Charger = {
  id: number;
  station_id: number;
  code: string;
  connector_type: ConnectorType;
  max_power_kw: number;
  status: ChargerStatus;
  priority: ChargerPriority;
};

export type ChargerInput = Omit<Charger, 'id' | 'station_id' | 'priority'> & { priority?: ChargerPriority };

type ChargerListResponse = {
  data: Charger[];
};

type ChargerResponse = {
  data: Charger;
};

type ApiErrorResponse = {
  message?: string;
  errors?: Record<string, string[]>;
};

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

async function chargerRequest<T>(path: string, method = 'GET', body?: object): Promise<T> {
  if (!apiBaseUrl) {
    throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  }

  const token = await getStoredAuthToken();
  if (!token) {
    throw new Error('Please sign in again to manage chargers.');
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
    const firstValidationError = payload?.errors
      ? Object.values(payload.errors).flat()[0]
      : undefined;
    throw new Error(firstValidationError ?? payload?.message ?? 'The charger request could not be completed.');
  }

  return payload as T;
}

export async function getChargers(stationId: number): Promise<Charger[]> {
  const response = await chargerRequest<ChargerListResponse>(`stations/${stationId}/chargers`);
  return response.data;
}

export async function createCharger(stationId: number, input: ChargerInput): Promise<Charger> {
  const response = await chargerRequest<ChargerResponse>(`stations/${stationId}/chargers`, 'POST', input);
  return response.data;
}

export async function updateCharger(id: number, input: ChargerInput): Promise<Charger> {
  const response = await chargerRequest<ChargerResponse>(`chargers/${id}`, 'PUT', input);
  return response.data;
}

export async function updateChargerPriority(id: number, priority: ChargerPriority): Promise<Charger> {
  const response = await chargerRequest<ChargerResponse>(`chargers/${id}`, 'PATCH', { priority });
  return response.data;
}

export async function deleteCharger(id: number): Promise<void> {
  await chargerRequest<{ message: string }>(`chargers/${id}`, 'DELETE');
}
