import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDashboardRoute } from '@/services/auth';
import { formatMalaysiaDateTime } from '@/services/date-time';
import { DlmNavigation } from '@/components/dlm-navigation';
import { exportHtmlPdf } from '@/services/payment-exports';
import { useDlm } from '@/viewmodels/use-dlm';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const periods = [7, 30, 90] as const;
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] ?? character);

export default function EnergyReportScreen() {
  const model = useDlm();
  const { loadStationData, refreshStationLive } = model;
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [days, setDays] = useState<number>(30);
  const [showAllForReport, setShowAllForReport] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const station = model.stations.find((item) => item.id === selectedStationId) ?? model.stations[0];
  const stationId = station?.id;
  const report = model.energyReport;
  const reportKey = `${stationId ?? 'none'}:${days}`;
  const showAllReadings = showAllForReport === reportKey;
  const maxEnergy = Math.max(0.1, ...(report?.trend.map((item) => item.energy_kwh) ?? []));
  const readings = report?.readings ?? [];
  const visibleReadings = showAllReadings ? readings : readings.slice(0, 10);

  useEffect(() => {
    if (stationId) void loadStationData(stationId, days);
  }, [days, loadStationData, stationId]);

  useEffect(() => {
    if (!stationId) return undefined;
    const timer = setInterval(() => { void refreshStationLive(stationId); }, 5000);
    return () => clearInterval(timer);
  }, [refreshStationLive, stationId]);

  async function exportReport() {
    if (!report || !station) return;
    setExporting(true);
    setExportError('');
    try {
      const daily = report.trend.map((item) => `<tr><td>${escapeHtml(item.date)}</td><td>${item.energy_kwh.toFixed(2)} kWh</td><td>${item.peak_demand_kw.toFixed(2)} kW</td></tr>`).join('');
      const chargers = report.distribution.map((item) => `<tr><td>${escapeHtml(item.charger_code)}</td><td>${item.energy_kwh.toFixed(2)} kWh</td></tr>`).join('');
      const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:14px Arial;color:#17231D;padding:28px}h1{color:#168451}h2{margin-top:24px}table{width:100%;border-collapse:collapse}td,th{text-align:left;border-bottom:1px solid #DCE9DF;padding:8px}.summary{background:#EAF7EF;padding:14px;border-radius:10px}</style></head><body><h1>EV Charge · Dynamic load energy report</h1><p>${escapeHtml(station.name)} · Last ${report.days} days</p><div class="summary"><b>Total energy:</b> ${report.total_energy_kwh.toFixed(2)} kWh &nbsp; <b>Peak demand:</b> ${report.peak_demand_kw.toFixed(2)} kW<br><b>Average power:</b> ${report.average_power_kw.toFixed(2)} kW &nbsp; <b>Readings:</b> ${report.reading_count}</div><h2>Daily energy and demand</h2><table><tr><th>Date</th><th>Energy</th><th>Peak demand</th></tr>${daily || '<tr><td colspan="3">No readings.</td></tr>'}</table><h2>Energy by charger</h2><table><tr><th>Charger</th><th>Energy</th></tr>${chargers || '<tr><td colspan="2">No readings.</td></tr>'}</table></body></html>`;
      await exportHtmlPdf(html, 'Share or save energy report');
    } catch (failure) {
      setExportError(failure instanceof Error ? failure.message : 'Could not export the energy report.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.replace(getDashboardRoute())} style={styles.backButton}>
            <Text style={styles.backText}>‹  Dashboard</Text>
          </Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>ENERGY OPERATIONS</Text>
          <Text style={styles.title}>Energy report</Text>
          <Text style={styles.subtitle}>Review electricity use, peak demand, and charger energy distribution.</Text>
        </View>
        <DlmNavigation alerts={model.alerts} savingAlertId={model.savingAlertId} onAcknowledge={(alertId) => { void model.acknowledgeAlert(alertId); }} />

        {model.error || exportError ? <Text accessibilityRole="alert" style={styles.error}>{exportError || model.error}</Text> : null}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Choose a station</Text>
          <Pressable accessibilityRole="button" disabled={model.isLoadingTelemetry} onPress={() => { if (stationId) void model.loadStationData(stationId, days); }} style={styles.refreshButton}>
            <Text style={styles.refreshText}>{model.isLoadingTelemetry ? 'Updating…' : 'Refresh'}</Text>
          </Pressable>
        </View>
        <View style={styles.stationPicker}>
          {model.stations.map((item) => {
            const selected = item.id === station?.id;
            return (
              <Pressable key={item.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSelectedStationId(item.id)} style={[styles.stationChip, selected && styles.stationChipSelected]}>
                <Text style={[styles.stationChipText, selected && styles.stationChipTextSelected]}>{item.name}</Text>
              </Pressable>
            );
          })}
        </View>
        {station ? <Text style={styles.stationName}>{station.name}</Text> : null}

        <View style={styles.periodRow}>
          {periods.map((period) => (
            <Pressable key={period} accessibilityRole="button" accessibilityState={{ selected: days === period }} onPress={() => setDays(period)} style={[styles.periodButton, days === period && styles.periodButtonSelected]}>
              <Text style={[styles.periodText, days === period && styles.periodTextSelected]}>{period} days</Text>
            </Pressable>
          ))}
        </View>

        {report && station ? <Pressable accessibilityRole="button" disabled={exporting} onPress={() => { void exportReport(); }} style={{ backgroundColor: green, borderRadius: 10, padding: 12, alignItems: 'center', marginBottom: 12 }}><Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>{exporting ? 'Preparing PDF…' : 'Export report as PDF'}</Text></Pressable> : null}

        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Energy used</Text><Text style={styles.metricValue}>{(report?.total_energy_kwh ?? 0).toFixed(1)} kWh</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Peak demand</Text><Text style={styles.metricValue}>{(report?.peak_demand_kw ?? 0).toFixed(1)} kW</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Average power</Text><Text style={styles.metricValue}>{(report?.average_power_kw ?? 0).toFixed(1)} kW</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Power readings</Text><Text style={styles.metricValue}>{report?.reading_count ?? 0}</Text></View>
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.cardTitle}>Energy consumption trend</Text>
          <Text style={styles.cardSubtitle}>Daily energy recorded · kWh</Text>
          {report?.trend.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chartBars}>
              {report.trend.map((point) => (
                <View key={point.date} style={styles.chartColumn}>
                  <Text style={styles.chartValue}>{point.energy_kwh.toFixed(1)}</Text>
                  <View style={styles.chartTrack}><View style={[styles.chartFill, { height: `${Math.max(4, point.energy_kwh / maxEnergy * 100)}%` }]} /></View>
                  <Text style={styles.chartDate}>{point.date.slice(5)}</Text>
                </View>
              ))}
            </ScrollView>
          ) : <Text style={styles.emptyText}>{model.isLoadingTelemetry ? 'Loading energy readings…' : 'No energy readings recorded for this period yet.'}</Text>}
        </View>

        <View style={styles.distributionCard}>
          <Text style={styles.cardTitle}>Energy by charger</Text>
          <Text style={styles.cardSubtitle}>Total recorded energy for the selected period</Text>
          {(report?.distribution ?? []).length === 0 ? <Text style={styles.emptyText}>Charger energy distribution will appear when readings are available.</Text> : report?.distribution.map((item) => (
            <View key={item.charger_id} style={styles.reportRow}>
              <Text style={styles.reportCharger}>{item.charger_code}</Text>
              <Text style={styles.reportEnergy}>{item.energy_kwh.toFixed(2)} kWh</Text>
            </View>
          ))}
        </View>

        <View style={styles.readingsCard}>
          <Text style={styles.cardTitle}>Power reading history</Text>
          <Text style={styles.cardSubtitle}>Values you entered for this station and date range · newest first</Text>
          {visibleReadings.length === 0 ? <Text style={styles.emptyText}>No power readings recorded for this period yet.</Text> : visibleReadings.map((reading) => (
            <View key={reading.power_usage_id} style={styles.readingRow}>
              <View style={styles.readingHeading}>
                <Text style={styles.reportCharger}>{reading.charger_code ?? 'Charger'}</Text>
                <Text style={styles.readingDate}>{formatMalaysiaDateTime(reading.recorded_at)}</Text>
              </View>
              <View style={styles.readingValues}>
                <Text style={styles.reportEnergy}>{reading.power_kw.toFixed(1)} kW</Text>
                <Text style={styles.reportEnergy}>{reading.energy_kwh.toFixed(2)} kWh</Text>
              </View>
            </View>
          ))}
          {readings.length > 10 ? (
            <Pressable accessibilityRole="button" onPress={() => setShowAllForReport(showAllReadings ? null : reportKey)} style={styles.showReadingsButton}>
              <Text style={styles.showReadingsText}>{showAllReadings ? 'Show latest 10' : `Show all ${readings.length} readings`}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F4F7F4' },
  page: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 12, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  backButton: { paddingVertical: 8, paddingRight: 12 },
  backText: { color: green, fontSize: 13, fontWeight: '700' },
  brand: { color: ink, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 },
  titleBlock: { marginTop: 26, marginBottom: 8 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 26, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitle: { color: ink, fontSize: 16, fontWeight: '700' },
  refreshButton: { padding: 6 },
  refreshText: { color: green, fontSize: 11, fontWeight: '700' },
  stationPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  stationChip: { borderRadius: 18, borderWidth: 1, borderColor: '#DCE9DF', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8 },
  stationChipSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  stationChipText: { color: muted, fontSize: 10, fontWeight: '600' },
  stationChipTextSelected: { color: green, fontWeight: '800' },
  stationName: { color: ink, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  periodRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  periodButton: { borderRadius: 18, borderWidth: 1, borderColor: '#DCE9DF', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8 },
  periodButtonSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  periodText: { color: muted, fontSize: 10, fontWeight: '600' },
  periodTextSelected: { color: green, fontWeight: '800' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  metricCard: { flex: 1, minWidth: '46%', minHeight: 90, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 13 },
  metricLabel: { color: muted, fontSize: 10, fontWeight: '600' },
  metricValue: { color: ink, fontSize: 19, fontWeight: '800', marginTop: 10 },
  chartCard: { borderRadius: 14, borderWidth: 1, borderColor: '#E5ECE7', backgroundColor: '#FFFFFF', padding: 14, marginBottom: 12 },
  cardTitle: { color: ink, fontSize: 14, fontWeight: '700' },
  cardSubtitle: { color: muted, fontSize: 10, marginTop: 4 },
  chartBars: { height: 158, alignItems: 'flex-end', gap: 12, paddingTop: 15, paddingHorizontal: 4 },
  chartColumn: { width: 38, height: 132, alignItems: 'center', justifyContent: 'flex-end' },
  chartValue: { color: muted, fontSize: 8, marginBottom: 4 },
  chartTrack: { width: 22, height: 96, justifyContent: 'flex-end', borderRadius: 10, backgroundColor: '#EAF1EC', overflow: 'hidden' },
  chartFill: { width: '100%', borderRadius: 10, backgroundColor: green },
  chartDate: { color: muted, fontSize: 8, marginTop: 4 },
  emptyText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', paddingVertical: 15 },
  distributionCard: { borderRadius: 14, borderWidth: 1, borderColor: '#E5ECE7', backgroundColor: '#FFFFFF', padding: 14 },
  readingsCard: { borderRadius: 14, borderWidth: 1, borderColor: '#E5ECE7', backgroundColor: '#FFFFFF', padding: 14, marginTop: 12 },
  reportRow: { flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#EDF1EE', paddingVertical: 10 },
  readingRow: { borderBottomWidth: 1, borderBottomColor: '#EDF1EE', paddingVertical: 10 },
  readingHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  readingDate: { color: muted, fontSize: 9, flexShrink: 1, textAlign: 'right' },
  readingValues: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 7 },
  showReadingsButton: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 10 },
  showReadingsText: { color: green, fontSize: 10, fontWeight: '800' },
  reportCharger: { color: ink, fontSize: 11, fontWeight: '600' },
  reportEnergy: { color: green, fontSize: 11, fontWeight: '800' },
});
