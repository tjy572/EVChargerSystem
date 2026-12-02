import { useEffect, useState } from 'react';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { getBatteryReport, type BatteryReport } from '@/services/bess';
import { exportHtmlPdf } from '@/services/payment-exports';
import { BessPage, Button, Card, ErrorMessage, Section, StationChips, bessColors } from '@/components/bess-ui';
import { useBess } from '@/viewmodels/use-bess';

const periods = [7, 30, 90] as const;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);
type DateTarget = 'from' | 'to';
function parseInputDate(value: string): Date | null {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return date.getFullYear() === Number(match[3]) && date.getMonth() === Number(match[2]) - 1 && date.getDate() === Number(match[1]) ? date : null;
}
function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function toInputDate(date: Date): string {
  return `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`;
}
export default function BatteryEnergyReportScreen() {
  const model = useBess();
  const [stationId, setStationId] = useState<number | null>(null);
  const [days, setDays] = useState<number>(30);
  const [unitId, setUnitId] = useState<number | null>(null);
  const [fromDraft, setFromDraft] = useState('');
  const [toDraft, setToDraft] = useState('');
  const [dateTarget, setDateTarget] = useState<DateTarget | null>(null);
  const [appliedDates, setAppliedDates] = useState<{ fromDate: string; toDate: string } | null>(null);
  const [report, setReport] = useState<BatteryReport | null>(null);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const station = model.stations.find((item) => item.id === stationId) ?? model.stations[0];
  const batteries = model.batteries.filter((item) => item.station_id === station?.id);
  const today = new Date();
  const currentDateText = dateTarget === 'from' ? fromDraft : toDraft;
  const pickerDate = parseInputDate(currentDateText) ?? today;
  const minimumPickerDate = dateTarget === 'to' ? (parseInputDate(fromDraft) ?? undefined) : undefined;
  const maximumPickerDate = dateTarget === 'from' ? (parseInputDate(toDraft) ?? today) : today;

  useEffect(() => {
    if (!station) return;
    let active = true;
    getBatteryReport(station.id, { days, batteryId: unitId, ...appliedDates }).then((loaded) => { if (active) { setReport(loaded); setError(''); } })
      .catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : 'Could not load the battery report.'); });
    return () => { active = false; };
  }, [station, days, unitId, appliedDates]);

  const maxEnergy = Math.max(1, ...(report?.trend.flatMap((item) => [item.charged_energy_kwh, item.discharged_energy_kwh]) ?? []));
  const maxHealth = Math.max(100, ...(report?.health_trend.map((item) => item.average_state_of_health) ?? []));
  function applyDates() {
    const fromDate = parseInputDate(fromDraft.trim());
    const toDate = parseInputDate(toDraft.trim());
    if (!fromDate || !toDate) {
      setError('Enter valid dates in DD-MM-YYYY format or choose them with the calendar buttons.');
      return;
    }
    if (fromDate.getTime() > toDate.getTime() || toDate.getTime() > new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) {
      setError('The end date must be on or after the start date and cannot be in the future.');
      return;
    }
    setError('');
    setAppliedDates({ fromDate: toIsoDate(fromDate), toDate: toIsoDate(toDate) });
  }

  function resetDateRange() {
    Keyboard.dismiss();
    setDateTarget(null);
    setFromDraft('');
    setToDraft('');
    setAppliedDates(null);
    setDays(30);
    setError('');
  }

  async function exportReport() {
    if (!report || !station) return;
    setExporting(true);
    try {
      const trends = report.trend.map((item) => `<tr><td>${escapeHtml(item.date)}</td><td>${item.charged_energy_kwh.toFixed(2)} kWh</td><td>${item.discharged_energy_kwh.toFixed(2)} kWh</td></tr>`).join('');
      const health = report.health_trend.map((item) => `<tr><td>${escapeHtml(item.date)}</td><td>${item.average_state_of_health.toFixed(1)}%</td></tr>`).join('');
      const units = report.batteries.map((item) => `<tr><td>${escapeHtml(item.battery_name)}</td><td>${item.capacity_kwh.toFixed(2)} kWh</td><td>${item.state_of_charge.toFixed(1)}%</td><td>${escapeHtml(item.operating_mode)}</td><td>${item.stored_energy_kwh.toFixed(2)} kWh</td></tr>`).join('');
      const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Arial;color:#17231D;padding:28px}h1{color:#168451}h2{margin-top:24px}table{width:100%;border-collapse:collapse}td,th{text-align:left;border-bottom:1px solid #DCE9DF;padding:8px}.summary{background:#EAF7EF;padding:14px;border-radius:10px}.muted{color:#718078;font-size:12px}</style></head><body><h1>EV Charge · Battery energy report</h1><p>${escapeHtml(station.name)} · ${report.from_date} to ${report.to_date}</p><div class="summary"><b>Installed capacity:</b> ${report.installed_capacity_kwh.toFixed(2)} kWh &nbsp; <b>Stored now:</b> ${report.stored_energy_kwh.toFixed(2)} kWh<br><b>Charged:</b> ${report.charged_energy_kwh.toFixed(2)} kWh &nbsp; <b>Discharged:</b> ${report.discharged_energy_kwh.toFixed(2)} kWh<br><b>Estimated grid cost offset:</b> RM ${report.estimated_grid_cost_offset_rm.toFixed(2)}</div><h2>Battery performance</h2><table><tr><th>Battery</th><th>Capacity</th><th>SOC</th><th>Mode</th><th>Stored</th></tr>${units || '<tr><td colspan="5">No battery records.</td></tr>'}</table><h2>Charge and discharge history</h2><table><tr><th>Date</th><th>Charged</th><th>Discharged</th></tr>${trends || '<tr><td colspan="3">No readings.</td></tr>'}</table><h2>Health trend</h2><table><tr><th>Date</th><th>Average SOH</th></tr>${health || '<tr><td colspan="2">No health records.</td></tr>'}</table><p class="muted">Grid cost offset is estimated using station tariff and discharged energy. It is not a measured saving.</p></body></html>`;
      await exportHtmlPdf(html, 'Share or save battery energy report');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not export the battery report.');
    } finally {
      setExporting(false);
    }
  }

  return <BessPage eyebrow="ENERGY OPERATIONS" title="Energy storage reports" subtitle="Review battery utilization, stored energy, charge and discharge history, and battery health trends.">
    <ErrorMessage>{error || model.error}</ErrorMessage>
    <Section title="Choose a station" right={model.isLoading ? 'Loading…' : undefined} />
    <StationChips stations={model.stations} selectedId={station?.id ?? null} onSelect={(item) => { setStationId(item.id); setUnitId(null); setError(''); setAppliedDates(null); setFromDraft(''); setToDraft(''); }} />
    {station ? <>
      <Section title="Battery unit" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 13 }}>
        {[{ battery_id: null, battery_name: 'All units' }, ...batteries].map((item) => {
          const selected = item.battery_id === unitId;
          return <Pressable key={item.battery_id ?? 'all'} onPress={() => { setUnitId(item.battery_id); setAppliedDates(null); }} style={{ borderRadius: 20, borderWidth: 1, borderColor: selected ? bessColors.green : bessColors.border, backgroundColor: selected ? bessColors.pale : '#FFFFFF', paddingHorizontal: 11, paddingVertical: 8 }}><Text style={{ color: selected ? bessColors.green : bessColors.muted, fontSize: 10, fontWeight: selected ? '800' : '600' }}>{item.battery_name}</Text></Pressable>;
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>{periods.map((period) => <Pressable key={period} accessibilityRole="button" accessibilityState={{ selected: days === period && !appliedDates }} onPress={() => { setDays(period); setAppliedDates(null); }} style={{ borderWidth: 1, borderColor: days === period && !appliedDates ? bessColors.green : bessColors.border, borderRadius: 9, backgroundColor: days === period && !appliedDates ? bessColors.pale : '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8 }}><Text style={{ color: days === period && !appliedDates ? bessColors.green : bessColors.muted, fontSize: 10, fontWeight: '700' }}>{period} days</Text></Pressable>)}</View>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
          <Text style={{ color: bessColors.ink, fontSize: 11, fontWeight: '700' }}>Custom date range</Text>
          <Pressable accessibilityRole="button" onPress={resetDateRange} style={{ paddingHorizontal: 8, paddingVertical: 5 }}>
            <Text style={{ color: bessColors.green, fontSize: 10, fontWeight: '800' }}>Reset</Text>
          </Pressable>
        </View>
        <Text style={{ color: bessColors.ink, fontSize: 10, fontWeight: '700', marginBottom: 6 }}>From date (DD-MM-YYYY)</Text>
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#B8E5CC', borderRadius: 11, paddingLeft: 12, backgroundColor: '#F8FCF9', marginBottom: 12 }}>
          <TextInput accessibilityLabel="Start date in day-month-year format" value={fromDraft} onChangeText={setFromDraft} placeholder="DD-MM-YYYY" placeholderTextColor="#9AA9A0" keyboardType="default" maxLength={10} style={{ flex: 1, color: bessColors.ink, fontSize: 13, paddingVertical: 10 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Open start date calendar" onPress={() => { Keyboard.dismiss(); setDateTarget('from'); }} style={{ paddingHorizontal: 14, paddingVertical: 13 }}><Text style={{ color: bessColors.green, fontSize: 11, fontWeight: '800' }}>Calendar</Text></Pressable>
        </View>
        <Text style={{ color: bessColors.ink, fontSize: 10, fontWeight: '700', marginBottom: 6 }}>To date (DD-MM-YYYY)</Text>
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#B8E5CC', borderRadius: 11, paddingLeft: 12, backgroundColor: '#F8FCF9', marginBottom: 12 }}>
          <TextInput accessibilityLabel="End date in day-month-year format" value={toDraft} onChangeText={setToDraft} placeholder="DD-MM-YYYY" placeholderTextColor="#9AA9A0" keyboardType="default" maxLength={10} style={{ flex: 1, color: bessColors.ink, fontSize: 13, paddingVertical: 10 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Open end date calendar" onPress={() => { Keyboard.dismiss(); setDateTarget('to'); }} style={{ paddingHorizontal: 14, paddingVertical: 13 }}><Text style={{ color: bessColors.green, fontSize: 11, fontWeight: '800' }}>Calendar</Text></Pressable>
        </View>
        {dateTarget ? <DateTimePicker key={dateTarget} mode="date" value={pickerDate} minimumDate={minimumPickerDate} maximumDate={maximumPickerDate} accentColor={bessColors.green} onValueChange={(_event, date) => { const selected = toInputDate(date); if (dateTarget === 'from') setFromDraft(selected); else setToDraft(selected); setDateTarget(null); }} onDismiss={() => setDateTarget(null)} /> : null}
        <Button label="Generate report" onPress={applyDates} />
      </Card>
    </> : null}
    {report ? <>
      <Button label={exporting ? 'Preparing PDF…' : 'Export report as PDF'} onPress={() => { void exportReport(); }} disabled={exporting} />
      <Card style={{ backgroundColor: bessColors.pale }}><Text style={{ color: bessColors.green, fontSize: 10, fontWeight: '800' }}>ENERGY STORED NOW</Text><Text style={{ color: bessColors.green, fontSize: 27, fontWeight: '800', marginTop: 8 }}>{report.stored_energy_kwh.toFixed(2)} kWh</Text><Text style={{ color: '#326849', fontSize: 10, marginTop: 3 }}>of {report.installed_capacity_kwh.toFixed(2)} kWh installed capacity · {report.from_date} to {report.to_date}</Text></Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9 }}>
        <Card style={{ flex: 1, minWidth: '46%' }}><Text style={{ color: bessColors.muted, fontSize: 10 }}>Energy charged</Text><Text style={{ color: bessColors.ink, fontSize: 18, fontWeight: '800', marginTop: 8 }}>{report.charged_energy_kwh.toFixed(2)} kWh</Text></Card>
        <Card style={{ flex: 1, minWidth: '46%' }}><Text style={{ color: bessColors.muted, fontSize: 10 }}>Energy discharged</Text><Text style={{ color: bessColors.ink, fontSize: 18, fontWeight: '800', marginTop: 8 }}>{report.discharged_energy_kwh.toFixed(2)} kWh</Text></Card>
        <Card style={{ flex: 1, minWidth: '46%' }}><Text style={{ color: bessColors.muted, fontSize: 10 }}>Battery units</Text><Text style={{ color: bessColors.ink, fontSize: 18, fontWeight: '800', marginTop: 8 }}>{report.battery_count}</Text></Card>
        <Card style={{ flex: 1, minWidth: '46%' }}><Text style={{ color: bessColors.muted, fontSize: 10 }}>Estimated grid cost offset</Text><Text style={{ color: bessColors.green, fontSize: 18, fontWeight: '800', marginTop: 8 }}>RM {report.estimated_grid_cost_offset_rm.toFixed(2)}</Text></Card>
      </View>
      <Card><Text style={{ color: bessColors.ink, fontSize: 14, fontWeight: '700' }}>Charge and discharge trend</Text><Text style={{ color: bessColors.muted, fontSize: 10, marginTop: 4 }}>Daily energy throughput (kWh)</Text>{report.trend.length ? report.trend.slice(-10).map((item) => <View key={item.date} style={{ marginTop: 13 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 }}><Text style={{ color: bessColors.muted, fontSize: 9 }}>{item.date}</Text><Text style={{ color: bessColors.muted, fontSize: 9 }}>+{item.charged_energy_kwh.toFixed(1)} / −{item.discharged_energy_kwh.toFixed(1)} kWh</Text></View><View style={{ height: 7, borderRadius: 5, backgroundColor: '#EDF2EE', overflow: 'hidden' }}><View style={{ width: `${Math.min(100, item.charged_energy_kwh / maxEnergy * 100)}%`, height: 7, backgroundColor: bessColors.green }} /></View><View style={{ height: 5, borderRadius: 5, backgroundColor: '#EDF2EE', overflow: 'hidden', marginTop: 3 }}><View style={{ width: `${Math.min(100, item.discharged_energy_kwh / maxEnergy * 100)}%`, height: 5, backgroundColor: '#E4B446' }} /></View></View>) : <Text style={{ color: bessColors.muted, fontSize: 11, textAlign: 'center', paddingVertical: 20 }}>No energy records found for this period.</Text>}</Card>
      <Card><Text style={{ color: bessColors.ink, fontSize: 14, fontWeight: '700' }}>Battery health trend</Text><Text style={{ color: bessColors.muted, fontSize: 10, marginTop: 4 }}>Average recorded SOH by day</Text>{report.health_trend.length ? report.health_trend.slice(-10).map((item) => <View key={item.date} style={{ marginTop: 12 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}><Text style={{ color: bessColors.muted, fontSize: 9 }}>{item.date}</Text><Text style={{ color: bessColors.ink, fontSize: 9 }}>{item.average_state_of_health.toFixed(1)}%</Text></View><View style={{ height: 6, borderRadius: 5, backgroundColor: '#EDF2EE', overflow: 'hidden' }}><View style={{ width: `${Math.min(100, item.average_state_of_health / maxHealth * 100)}%`, height: 6, backgroundColor: item.average_state_of_health < 70 ? '#C62828' : item.average_state_of_health < 85 ? '#E4B446' : bessColors.green }} /></View></View>) : <Text style={{ color: bessColors.muted, fontSize: 11, textAlign: 'center', paddingVertical: 16 }}>No health history for this period.</Text>}</Card>
      <Card style={{ backgroundColor: '#FFF5DF' }}><Text style={{ color: '#77520B', fontSize: 10, lineHeight: 15 }}>Grid cost offset is estimated as discharged kWh × the station tariff. It is not a measured saving. The data dictionary does not store energy source or conversion losses, so this report cannot calculate renewable share or round-trip efficiency.</Text></Card>
      <Section title="Battery performance" />
      {report.batteries.map((battery) => <Card key={battery.battery_id}><Text style={{ color: bessColors.ink, fontWeight: '700', fontSize: 12 }}>{battery.battery_name}</Text><Text style={{ color: bessColors.muted, fontSize: 10, marginTop: 5 }}>{battery.capacity_kwh.toFixed(2)} kWh · {battery.state_of_charge.toFixed(1)}% SOC · {battery.operating_mode}</Text><Text style={{ color: bessColors.green, fontSize: 11, fontWeight: '700', marginTop: 5 }}>{battery.stored_energy_kwh.toFixed(2)} kWh stored</Text></Card>)}
    </> : !model.isLoading ? <Card><Text style={{ color: bessColors.muted, fontSize: 11 }}>Choose a station to view its energy storage report.</Text></Card> : null}
  </BessPage>;
}
