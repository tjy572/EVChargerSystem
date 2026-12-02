import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDashboardRoute } from '@/services/auth';
import { DlmNavigation } from '@/components/dlm-navigation';
import { formatMalaysiaDateTime } from '@/services/date-time';
import { useDlm } from '@/viewmodels/use-dlm';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';

export default function PeakAlertsScreen() {
  const model = useDlm();
  const { loadStationData, refreshStationLive } = model;
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const station = model.stations.find((item) => item.id === selectedStationId) ?? model.stations[0];
  const stationId = station?.id;
  const alertsToAcknowledge = model.alerts.filter((alert) => alert.alert_status === 'active').length;

  useEffect(() => {
    if (stationId) void loadStationData(stationId, 30);
  }, [loadStationData, stationId]);

  useEffect(() => {
    if (!stationId) return undefined;
    const timer = setInterval(() => { void refreshStationLive(stationId); }, 5000);
    return () => clearInterval(timer);
  }, [refreshStationLive, stationId]);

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
          <Text style={styles.title}>Peak alert history</Text>
          <Text style={styles.subtitle}>Review current and previous peak alerts. Active alerts still need acknowledgment.</Text>
        </View>
        <DlmNavigation alerts={model.alerts} savingAlertId={model.savingAlertId} onAcknowledge={(alertId) => { void model.acknowledgeAlert(alertId); }} />

        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        <View style={styles.stationHeader}>
          <Text style={styles.sectionTitle}>Choose a station</Text>
          <Pressable accessibilityRole="button" disabled={model.isLoadingTelemetry} onPress={() => { if (stationId) void model.refreshStationLive(stationId); }} style={styles.refreshButton}>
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
        <View style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Recorded peak alerts</Text>
          <Text style={styles.summaryValue}>{model.alerts.length}</Text>
          <Text style={styles.summaryDetail}>{alertsToAcknowledge} still need acknowledgment</Text>
        </View>

        {model.alerts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No peak alerts recorded</Text>
            <Text style={styles.emptyText}>New alerts will appear here when readings reach the station warning threshold.</Text>
          </View>
        ) : model.alerts.map((alert) => (
          <View key={alert.alert_id} style={styles.alertCard}>
            <View style={styles.alertHeader}>
              <View style={[styles.severityDot, alert.alert_level === 'critical' && styles.severityDotCritical]} />
              <Text style={[styles.alertTitle, alert.alert_level === 'critical' && styles.alertTitleCritical]}>{alert.alert_level === 'critical' ? 'Critical load' : 'Peak load warning'}</Text>
              <Text style={[styles.statusBadge, alert.alert_status === 'active' && styles.statusBadgeActive]}>{alert.alert_status.replace('_', ' ')}</Text>
              <Text style={styles.alertTime}>{formatMalaysiaDateTime(alert.detected_at)}</Text>
            </View>
            <Text style={styles.alertDescription}>Recorded station load reached {alert.current_load_kw.toFixed(1)} kW against a {Number(alert.capacity_limit_kw).toFixed(1)} kW limit.</Text>
            {alert.alert_status === 'active' ? (
              <Pressable accessibilityRole="button" disabled={model.savingAlertId === alert.alert_id} onPress={() => { void model.acknowledgeAlert(alert.alert_id); }} style={[styles.acknowledgeButton, model.savingAlertId === alert.alert_id && styles.disabledButton]}>
                <Text style={styles.acknowledgeText}>{model.savingAlertId === alert.alert_id ? 'Saving…' : 'Acknowledge alert'}</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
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
  stationHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { color: ink, fontSize: 16, fontWeight: '700' },
  refreshButton: { padding: 6 },
  refreshText: { color: green, fontSize: 11, fontWeight: '700' },
  stationPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  stationChip: { borderRadius: 18, borderWidth: 1, borderColor: '#DCE9DF', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8 },
  stationChipSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  stationChipText: { color: muted, fontSize: 10, fontWeight: '600' },
  stationChipTextSelected: { color: green, fontWeight: '800' },
  stationName: { color: ink, fontSize: 16, fontWeight: '800', marginBottom: 10 },
  summaryCard: { borderRadius: 14, backgroundColor: '#EAF7EF', padding: 15, marginBottom: 12 },
  summaryLabel: { color: muted, fontSize: 11, fontWeight: '700' },
  summaryValue: { color: green, fontSize: 28, fontWeight: '800', marginTop: 4 },
  summaryDetail: { color: '#326849', fontSize: 10, marginTop: 3 },
  alertCard: { borderRadius: 14, borderWidth: 1, borderColor: '#F1E2BD', backgroundColor: '#FFFFFF', padding: 14, marginBottom: 10 },
  alertHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  severityDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D98E00' },
  severityDotCritical: { backgroundColor: '#C62828' },
  alertTitle: { flex: 1, color: '#805A10', fontSize: 12, fontWeight: '800' },
  alertTitleCritical: { color: '#B42318' },
  statusBadge: { overflow: 'hidden', borderRadius: 10, backgroundColor: '#EEF1EF', color: muted, fontSize: 8, fontWeight: '700', paddingHorizontal: 7, paddingVertical: 4, textTransform: 'capitalize' },
  statusBadgeActive: { backgroundColor: '#FFF4D8', color: '#805A10' },
  alertTime: { color: muted, fontSize: 8 },
  alertDescription: { color: '#6D5A34', fontSize: 11, lineHeight: 17, marginTop: 9 },
  acknowledgeButton: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', borderRadius: 8, backgroundColor: green, paddingHorizontal: 12, marginTop: 12 },
  acknowledgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  disabledButton: { opacity: 0.6 },
  emptyCard: { borderRadius: 14, borderWidth: 1, borderColor: '#E5ECE7', backgroundColor: '#FFFFFF', padding: 18, alignItems: 'center' },
  emptyTitle: { color: ink, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  emptyText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 6 },
});
