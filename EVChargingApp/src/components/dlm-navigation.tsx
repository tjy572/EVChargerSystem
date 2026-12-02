import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LoadAlertRecord } from '@/services/dlm';

const green = '#168451';
const items = [
  { path: '/dlm', label: 'Power, load & priority' },
  { path: '/dlm/peak-alerts', label: 'Peak alerts' },
  { path: '/dlm/energy-report', label: 'Energy report' },
] as const;

type DlmNavigationProps = {
  alerts?: LoadAlertRecord[];
  savingAlertId?: number | null;
  onAcknowledge?: (alertId: number) => void;
};

export function DlmNavigation({ alerts = [], savingAlertId = null, onAcknowledge }: DlmNavigationProps) {
  const pathname = usePathname();
  const pendingAlerts = alerts.filter((alert) => alert.alert_status === 'active');

  return (
    <View>
      <View style={styles.container}>
        {items.map((item) => {
          const selected = pathname === item.path;
          return (
            <Pressable
              key={item.path}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => router.push(item.path)}
              style={[styles.item, selected && styles.itemSelected]}>
              <Text style={[styles.label, selected && styles.labelSelected]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </View>
      {pendingAlerts.map((alert) => (
        <View key={alert.alert_id} style={styles.alertBanner}>
          <View style={styles.alertCopy}>
            <View style={styles.alertHeading}>
              <View style={[styles.alertDot, alert.alert_level === 'critical' && styles.alertDotCritical]} />
              <Text style={[styles.alertTitle, alert.alert_level === 'critical' && styles.alertTitleCritical]}>
                {alert.alert_level === 'critical' ? 'Critical peak alert' : 'Peak load warning'} · Needs acknowledgment
              </Text>
            </View>
            <Text style={styles.alertDetail}>
              {alert.current_load_kw.toFixed(1)} kW recorded · {Number(alert.capacity_limit_kw).toFixed(1)} kW limit
            </Text>
            <View style={styles.alertActions}>
              <Pressable
                accessibilityRole="button"
                disabled={savingAlertId === alert.alert_id}
                onPress={() => onAcknowledge?.(alert.alert_id)}
                style={[styles.acknowledgeButton, savingAlertId === alert.alert_id && styles.disabledButton]}>
                <Text style={styles.acknowledgeText}>{savingAlertId === alert.alert_id ? 'Saving…' : 'Acknowledge'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.push('/dlm/peak-alerts')} style={styles.historyButton}>
                <Text style={styles.historyText}>History</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 13, marginBottom: 10 },
  item: { borderWidth: 1, borderColor: '#D7E4DB', backgroundColor: '#FFFFFF', borderRadius: 9, paddingVertical: 7, paddingHorizontal: 9 },
  itemSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  label: { color: '#718078', fontSize: 9, fontWeight: '600' },
  labelSelected: { color: green, fontWeight: '800' },
  alertBanner: { borderWidth: 1, borderColor: '#F1DDAE', backgroundColor: '#FFF8E9', borderRadius: 11, padding: 11, marginBottom: 10 },
  alertHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  alertDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D98E00', marginTop: 3 },
  alertDotCritical: { backgroundColor: '#C62828' },
  alertCopy: { flex: 1 },
  alertTitle: { color: '#805A10', fontSize: 10, fontWeight: '800' },
  alertTitleCritical: { color: '#B42318' },
  alertDetail: { color: '#6D5A34', fontSize: 9, lineHeight: 14, marginTop: 3 },
  alertActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  acknowledgeButton: { borderRadius: 7, backgroundColor: '#168451', paddingHorizontal: 10, paddingVertical: 6 },
  acknowledgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  historyButton: { paddingHorizontal: 6, paddingVertical: 6 },
  historyText: { color: '#805A10', fontSize: 9, fontWeight: '800' },
  disabledButton: { opacity: 0.6 },
});
