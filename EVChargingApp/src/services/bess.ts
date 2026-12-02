import { getStoredAuthToken } from '@/services/auth';

export type Battery = {
  battery_id: number; station_id: number; battery_name: string; capacity_kwh: number;
  state_of_charge: number; operating_mode: 'charging' | 'discharging' | 'idle'; temperature: number;
  connection_status: 'online' | 'offline' | 'faulty'; updated_at?: string; latest_energy_usage?: EnergyUsage | null;
  latest_health_record?: HealthRecord | null; control_logs?: ControlLog[];
};
export type EnergyUsage = { usage_id: number; battery_id: number; charged_energy_kwh: number; discharged_energy_kwh: number; stored_energy_kwh: number; recorded_at: string };
export type HealthRecord = { health_record_id: number; battery_id: number; state_of_health: number; cycle_count: number; temperature: number; fault_status: string | null; maintenance_status: 'healthy' | 'attention_required' | 'maintenance_due' | 'critical'; recorded_at: string };
export type ControlLog = { control_log_id: number; previous_mode: string; new_mode: string; power_limit_kw: number | null; command_status: string; executed_at: string; remarks: string | null };
export type BatteryReport = { days: number; from_date: string; to_date: string; battery_count: number; installed_capacity_kwh: number; stored_energy_kwh: number; charged_energy_kwh: number; discharged_energy_kwh: number; estimated_grid_cost_offset_rm: number; trend: { date: string; charged_energy_kwh: number; discharged_energy_kwh: number }[]; health_trend: { date: string; average_state_of_health: number }[]; batteries: { battery_id: number; battery_name: string; capacity_kwh: number; state_of_charge: number; operating_mode: string; stored_energy_kwh: number }[] };
type Data<T> = { data: T; message?: string; errors?: Record<string, string[]> };
const base = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

async function request<T>(path: string, method = 'GET', body?: object): Promise<Data<T>> {
  if (!base) throw new Error('Set EXPO_PUBLIC_API_URL in EVChargingApp/.env.local first.');
  const token = await getStoredAuthToken();
  if (!token) throw new Error('Please sign in again to use Battery Energy Storage.');
  let response: Response;
  try {
    response = await fetch(`${base}/${path}`, { method, headers: { Accept: 'application/json', Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  } catch { throw new Error('Could not reach Laravel. Check that the backend server is running.'); }
  const payload = await response.json().catch(() => null) as (Data<T> & { message?: string }) | null;
  if (!response.ok) throw new Error((payload?.errors ? Object.values(payload.errors).flat()[0] : undefined) ?? payload?.message ?? 'Battery request failed.');
  return payload as Data<T>;
}

export async function getBatteries(stationId: number) { return (await request<Battery[]>(`stations/${stationId}/batteries`)).data; }
export async function addBattery(stationId: number, input: { battery_name: string; capacity_kwh: number; state_of_charge: number; connection_status: Battery['connection_status'] }) { return (await request<Battery>(`stations/${stationId}/batteries`, 'POST', input)).data; }
export async function updateBattery(id: number, input: { battery_name: string; capacity_kwh: number; state_of_charge: number; connection_status: Battery['connection_status'] }) { return (await request<Battery>(`batteries/${id}`, 'PATCH', input)).data; }
export async function updateBatteryConnection(id: number, connection_status: Battery['connection_status']) { return (await request<Battery>(`batteries/${id}/connection`, 'PATCH', { connection_status })).data; }
export async function setBatteryMode(id: number, newMode: Battery['operating_mode'], powerLimit: number | null) { return request<ControlLog>(`batteries/${id}/control`, 'POST', { new_mode: newMode, power_limit_kw: powerLimit }); }
export async function getEnergyUsage(id: number, days = 30) { return (await request<EnergyUsage[]>(`batteries/${id}/energy-usage?days=${days}`)).data; }
export async function addEnergyUsage(id: number, values: Pick<EnergyUsage, 'charged_energy_kwh' | 'discharged_energy_kwh' | 'stored_energy_kwh'>) { return (await request<EnergyUsage>(`batteries/${id}/energy-usage`, 'POST', values)).data; }
export async function getHealthRecords(id: number) { return (await request<HealthRecord[]>(`batteries/${id}/health-records`)).data; }
export async function addHealthRecord(id: number, values: Pick<HealthRecord, 'state_of_health' | 'cycle_count' | 'temperature' | 'fault_status' | 'maintenance_status'>) { return (await request<HealthRecord>(`batteries/${id}/health-records`, 'POST', values)).data; }
export async function getBatteryReport(stationId: number, filters: { days?: number; batteryId?: number | null; fromDate?: string; toDate?: string } = {}) { const query = new URLSearchParams(); if (filters.days) query.set('days', String(filters.days)); if (filters.batteryId) query.set('battery_id', String(filters.batteryId)); if (filters.fromDate) query.set('from_date', filters.fromDate); if (filters.toDate) query.set('to_date', filters.toDate); return (await request<BatteryReport>(`stations/${stationId}/battery-report?${query.toString()}`)).data; }
