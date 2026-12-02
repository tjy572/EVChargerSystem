import { useState } from 'react';
import { Alert, Text } from 'react-native';
import { setBatteryMode, type Battery } from '@/services/bess';
import { BatteryChips, BessPage, Button, Card, ErrorMessage, Field, InfoLine, Section, SelectChips, bessColors } from '@/components/bess-ui';
import { useBess } from '@/viewmodels/use-bess';

const modes: Battery['operating_mode'][] = ['charging', 'discharging', 'idle'];
export default function BatteryControlScreen() {
  const model = useBess(); const [batteryId, setBatteryId] = useState<number | null>(null); const [mode, setMode] = useState<Battery['operating_mode']>('idle'); const [limit, setLimit] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const battery = model.batteries.find((item) => item.battery_id === batteryId) ?? model.batteries[0];
  async function save() { if (!battery) return; const powerLimit = limit.trim() ? Number(limit) : null; if (powerLimit !== null && (!Number.isFinite(powerLimit) || powerLimit <= 0 || powerLimit > 100000)) { setError('Enter a power limit greater than 0 kW, or leave it blank.'); return; } setBusy(true); setError(''); setMessage(''); try { const result = await setBatteryMode(battery.battery_id, mode, powerLimit); setMessage(result.message ?? 'Operation recorded.'); await model.refresh(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not record this operation.'); } finally { setBusy(false); } }
  const health = battery?.latest_health_record;
  const safetyWarning = battery && (battery.connection_status !== 'online' ? 'The battery is recorded as offline or faulty; charging and discharging will be rejected.' : !health ? 'A health record is required before charging or discharging.' : health.state_of_health < 85 || health.maintenance_status === 'attention_required' ? 'Battery health needs attention. Review the latest record before proceeding.' : null);
  function confirmOperation() { if (!battery) return; Alert.alert('Confirm battery operation', `Record ${mode} for ${battery.battery_name}? This saves a software operation record and does not control connected hardware.`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Confirm', onPress: () => { void save(); } }]); }
  return <BessPage eyebrow="ENERGY OPERATIONS" title="Charge & discharge control" subtitle="Review battery safety information, confirm an operating mode, and record the command.">
    <ErrorMessage>{error || model.error}</ErrorMessage>
    <Section title="Choose a battery" />
    <BatteryChips batteries={model.batteries} selectedId={battery?.battery_id ?? null} onSelect={(item) => { setBatteryId(item.battery_id); setMode(item.operating_mode); setError(''); }} />
    {!battery && !model.isLoading ? <Card><Text style={{ color: bessColors.muted, fontSize: 11 }}>Add a battery first on the Batteries page.</Text></Card> : null}
    {battery ? <>
      <Card><Text style={{ color: bessColors.ink, fontSize: 15, fontWeight: '700', marginBottom: 7 }}>{battery.battery_name}</Text><InfoLine label="Current charge" value={`${Number(battery.state_of_charge).toFixed(1)}%`} /><InfoLine label="SOC operating range" value="10%–95%" /><InfoLine label="Battery temperature" value={`${Number(battery.temperature).toFixed(1)}°C · limit 40°C`} /><InfoLine label="State of health" value={health ? `${Number(health.state_of_health).toFixed(1)}% · minimum 70%` : 'Not recorded'} /><InfoLine label="Connection" value={battery.connection_status} /><InfoLine label="Maintenance" value={health?.maintenance_status ?? 'not recorded'} />{safetyWarning ? <Text style={{ color: '#77520B', backgroundColor: '#FFF5DF', fontSize: 10, lineHeight: 15, padding: 9, borderRadius: 9, marginTop: 9 }}>{safetyWarning}</Text> : null}</Card>
      <Card><SelectChips label="Operating mode" values={modes} selected={mode} onSelect={setMode} /><Field label="Power limit (kW), optional" value={limit} onChangeText={setLimit} placeholder={`No more than ${battery.station_id ? model.stations.find((item) => item.id === battery.station_id)?.max_capacity_kw ?? 'station limit' : 'station limit'}`} keyboardType="decimal-pad" />{message ? <Text style={{ color: bessColors.green, fontSize: 11, lineHeight: 16, marginBottom: 8 }}>{message}</Text> : null}<Button label={busy ? 'Saving…' : `Confirm ${mode}`} onPress={confirmOperation} disabled={busy} /></Card>
      <Section title="Recent control records" />
      {battery.control_logs?.length ? battery.control_logs.map((log) => <Card key={log.control_log_id}><InfoLine label="Requested mode" value={`${log.new_mode} · ${log.command_status}`} /><Text style={{ color: bessColors.muted, fontSize: 10, lineHeight: 15, marginTop: 5 }}>{log.remarks}</Text></Card>) : <Card><Text style={{ color: bessColors.muted, fontSize: 11 }}>No operating commands recorded yet.</Text></Card>}
    </> : null}
  </BessPage>;
}
