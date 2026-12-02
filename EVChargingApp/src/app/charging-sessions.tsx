import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { endChargingSession, type ChargingSession } from '@/services/charging-sessions';
import { formatMalaysiaDateTime } from '@/services/date-time';
import { type SessionFilter, useChargingSessions } from '@/viewmodels/use-charging-sessions';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const filters: { label: string; value: SessionFilter }[] = [
  { label: 'All', value: 'all' },
  { label: 'Active', value: 'active' },
  { label: 'Completed', value: 'completed' },
];

function formatDate(value: string): string {
  const formatted = formatMalaysiaDateTime(value);
  return formatted === 'Date unavailable' ? 'Time unavailable' : formatted;
}

function statusColors(status: string) {
  if (status === 'active') return { backgroundColor: '#EAF7EF', color: green };
  if (status === 'completed') return { backgroundColor: '#EEF1EF', color: '#59675F' };
  return { backgroundColor: '#FFF4DE', color: '#94650A' };
}

function SessionCard({
  session,
  energyValue,
  isEnding,
  onEnergyChange,
  onEnd,
  onPay,
}: {
  session: ChargingSession;
  energyValue: string;
  isEnding: boolean;
  onEnergyChange: (value: string) => void;
  onEnd: () => void;
  onPay: () => void;
}) {
  const colors = statusColors(session.status);
  const isActive = session.status === 'active' && session.ended_at === null;
  return (
    <View style={styles.sessionCard}>
      <View style={styles.sessionTop}>
        <View style={styles.sessionTitleBlock}>
          <Text style={styles.stationName}>{session.station?.name ?? 'Unknown station'}</Text>
          <Text style={styles.chargerName}>{session.charger?.code ?? 'Unknown charger'} · {session.charger?.connector_type ?? 'Connector unavailable'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: colors.backgroundColor }]}>
          <Text style={[styles.statusText, { color: colors.color }]}>{session.status.replace(/_/g, ' ')}</Text>
        </View>
      </View>
      <View style={styles.separator} />
      <View style={styles.detailsRow}>
        <View>
          <Text style={styles.detailLabel}>Started</Text>
          <Text style={styles.detailValue}>{formatDate(session.started_at)}</Text>
        </View>
        <View style={styles.energyBlock}>
          <Text style={styles.detailLabel}>Energy delivered</Text>
          <Text style={styles.energyValue}>{Number(session.energy_kwh).toFixed(2)} kWh</Text>
        </View>
      </View>
      {session.ended_at ? <Text style={styles.endedAt}>Ended {formatDate(session.ended_at)}</Text> : null}
      {isActive ? (
        <View style={styles.endSessionRow}>
          <View style={styles.energyInputBlock}>
            <Text style={styles.detailLabel}>Final energy (kWh)</Text>
            <TextInput
              accessibilityLabel="Final energy in kilowatt-hours"
              editable={!isEnding}
              keyboardType="decimal-pad"
              onChangeText={onEnergyChange}
              value={energyValue}
              style={styles.energyInput}
            />
          </View>
          <Pressable accessibilityRole="button" disabled={isEnding} onPress={onEnd} style={styles.endButton}>
            <Text style={styles.endButtonText}>{isEnding ? 'Ending…' : 'End session'}</Text>
          </Pressable>
        </View>
      ) : null}
      {session.status === 'completed' && !session.has_payment && Number(session.energy_kwh) > 0 ? (
        <Pressable accessibilityRole="button" onPress={onPay} style={styles.payButton}>
          <Text style={styles.payButtonText}>Pay for this session  →</Text>
        </Pressable>
      ) : null}
      {session.status === 'completed' && !session.has_payment && Number(session.energy_kwh) <= 0 ? (
        <View style={styles.noPaymentNote}>
          <Text style={styles.noPaymentText}>No energy delivered · No payment due (RM 0.00)</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function ChargingSessionsScreen() {
  const model = useChargingSessions();
  const [energyValues, setEnergyValues] = useState<Record<number, string>>({});
  const [endingSessionId, setEndingSessionId] = useState<number | null>(null);
  const [sessionActionError, setSessionActionError] = useState('');

  async function handleEndSession(sessionId: number) {
    const rawEnergy = energyValues[sessionId] ?? '0';
    const energyKwh = Number(rawEnergy);
    if (!Number.isFinite(energyKwh) || energyKwh < 0) {
      setSessionActionError('Enter a valid energy amount of 0 kWh or more.');
      return;
    }

    setEndingSessionId(sessionId);
    setSessionActionError('');
    try {
      await endChargingSession(sessionId, energyKwh);
      if (model.filter === 'active') {
        model.selectFilter('completed');
      } else {
        await model.refresh();
      }
    } catch (requestError) {
      setSessionActionError(requestError instanceof Error ? requestError.message : 'Could not end this charging session.');
    } finally {
      setEndingSessionId(null);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>‹  Dashboard</Text>
          </Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>NETWORK OPERATIONS</Text>
          <Text style={styles.title}>Charging sessions</Text>
          <Text style={styles.subtitle}>Review live and completed charging activity from your network.</Text>
        </View>

        <View style={styles.infoNote}>
          <View style={styles.infoDot} />
          <Text style={styles.infoText}>Test controls update session records in your Laravel database.</Text>
        </View>

        <View style={styles.filters}>
          {filters.map((item) => {
            const selected = model.filter === item.value;
            return (
              <Pressable
                key={item.value}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => model.selectFilter(item.value)}
                style={[styles.filterButton, selected && styles.filterButtonSelected]}>
                <Text style={[styles.filterText, selected && styles.filterTextSelected]}>{item.label}</Text>
              </Pressable>
            );
          })}
          <Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }} style={styles.refreshButton}>
            <Text style={styles.refreshText}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text>
          </Pressable>
        </View>

        {model.error ? (
          <View>
            <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text>
            <Pressable accessibilityRole="button" onPress={() => { void model.refresh(); }} style={styles.retryButton}>
              <Text style={styles.retryText}>Try again</Text>
            </Pressable>
          </View>
        ) : null}
        {sessionActionError ? <Text accessibilityRole="alert" style={styles.error}>{sessionActionError}</Text> : null}

        {model.isLoading && model.sessions.length === 0 ? <Text style={styles.loadingText}>Loading sessions…</Text> : null}
        {!model.isLoading && !model.error && model.sessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>ϟ</Text>
            <Text style={styles.emptyTitle}>No sessions found</Text>
            <Text style={styles.emptyText}>Charging session records will appear here when your database has session activity.</Text>
          </View>
        ) : null}

        {model.sessions.map((session) => (
          <SessionCard
            key={session.id}
            session={session}
            energyValue={energyValues[session.id] ?? '0'}
            isEnding={endingSessionId === session.id}
            onEnergyChange={(value) => {
              setEnergyValues((current) => ({ ...current, [session.id]: value.replace(/[^0-9.]/g, '') }));
            }}
            onEnd={() => { void handleEndSession(session.id); }}
            onPay={() => router.push({ pathname: '/payments', params: { sessionId: String(session.id) } })}
          />
        ))}
        <Text style={styles.limitNote}>Showing the latest 50 records.</Text>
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
  titleBlock: { marginTop: 28, marginBottom: 18 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 28, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  infoNote: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, backgroundColor: '#EAF7EF', paddingHorizontal: 12, marginBottom: 16 },
  infoDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: green },
  infoText: { flex: 1, color: '#326849', fontSize: 11, fontWeight: '600' },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  filterButton: { borderWidth: 1, borderColor: '#D7E4DB', backgroundColor: '#FFFFFF', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  filterButtonSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  filterText: { color: muted, fontSize: 11, fontWeight: '600' },
  filterTextSelected: { color: green },
  refreshButton: { marginLeft: 'auto', paddingVertical: 8, paddingHorizontal: 4 },
  refreshText: { color: green, fontSize: 11, fontWeight: '700' },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17 },
  retryButton: { alignSelf: 'flex-start', paddingVertical: 9, paddingHorizontal: 4 },
  retryText: { color: green, fontSize: 12, fontWeight: '700' },
  loadingText: { color: muted, textAlign: 'center', paddingVertical: 24, fontSize: 12 },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E5ECE7', padding: 24, alignItems: 'center', marginTop: 6 },
  emptyIcon: { color: green, fontSize: 28, fontWeight: '800', marginBottom: 6 },
  emptyTitle: { color: ink, fontSize: 15, fontWeight: '700' },
  emptyText: { color: muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  sessionCard: { borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 15, marginBottom: 11 },
  sessionTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  sessionTitleBlock: { flex: 1 },
  stationName: { color: ink, fontSize: 14, fontWeight: '700' },
  chargerName: { color: muted, fontSize: 11, marginTop: 5 },
  statusBadge: { borderRadius: 9, paddingVertical: 4, paddingHorizontal: 8 },
  statusText: { fontSize: 10, fontWeight: '700', textTransform: 'capitalize' },
  separator: { height: 1, backgroundColor: '#EEF2EF', marginVertical: 12 },
  detailsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  detailLabel: { color: muted, fontSize: 10, fontWeight: '600' },
  detailValue: { color: ink, fontSize: 11, fontWeight: '600', marginTop: 4 },
  energyBlock: { alignItems: 'flex-end' },
  energyValue: { color: green, fontSize: 12, fontWeight: '800', marginTop: 4 },
  endedAt: { color: muted, fontSize: 10, marginTop: 8 },
  endSessionRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, borderTopWidth: 1, borderTopColor: '#EEF2EF', marginTop: 12, paddingTop: 11 },
  energyInputBlock: { flex: 1 },
  energyInput: { minHeight: 38, borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, color: ink, paddingHorizontal: 10, fontSize: 12, marginTop: 5 },
  endButton: { minHeight: 38, justifyContent: 'center', borderRadius: 9, backgroundColor: '#168451', paddingHorizontal: 13 },
  endButtonText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  payButton: { alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center', borderRadius: 9, backgroundColor: '#EAF7EF', paddingHorizontal: 11, marginTop: 11 },
  payButtonText: { color: green, fontSize: 11, fontWeight: '700' },
  noPaymentNote: { alignSelf: 'flex-start', borderRadius: 9, backgroundColor: '#EAF7EF', paddingVertical: 9, paddingHorizontal: 11, marginTop: 11 },
  noPaymentText: { color: green, fontSize: 10, fontWeight: '700' },
  limitNote: { color: muted, fontSize: 10, textAlign: 'center', paddingTop: 5 },
});
