import { router, useLocalSearchParams } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useCallback, useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { endChargingSession, getChargingSessions, startChargingSession, type ChargingSession } from '@/services/charging-sessions';
import type { ChargerStatus, ConnectorType } from '@/services/chargers';
import { useChargers } from '@/viewmodels/use-chargers';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const connectorTypes: ConnectorType[] = ['CCS2', 'Type 2', 'CHAdeMO', 'GB/T', 'Other'];
const chargerStatuses: ChargerStatus[] = ['available', 'charging', 'offline', 'maintenance'];
const statusColors: Record<ChargerStatus, { background: string; foreground: string }> = {
  available: { background: '#EAF7EF', foreground: green },
  charging: { background: '#E8F2FF', foreground: '#285DA8' },
  offline: { background: '#EEF1EF', foreground: '#67736C' },
  maintenance: { background: '#FFF4DE', foreground: '#94650A' },
};

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function StationChargersScreen() {
  const { stationId: routeStationId } = useLocalSearchParams<{ stationId: string }>();
  const stationId = Number(routeStationId);
  const model = useChargers(stationId);
  const [startingSessionId, setStartingSessionId] = useState<number | null>(null);
  const [endingSessionId, setEndingSessionId] = useState<number | null>(null);
  const [activeSessions, setActiveSessions] = useState<ChargingSession[]>([]);
  const [finalEnergyBySession, setFinalEnergyBySession] = useState<Record<number, string>>({});
  const [isLoadingActiveSessions, setIsLoadingActiveSessions] = useState(true);
  const [sessionActionError, setSessionActionError] = useState('');
  const [sessionActionMessage, setSessionActionMessage] = useState('');

  const refreshActiveSessions = useCallback(async () => {
    try {
      setActiveSessions(await getChargingSessions('active'));
    } catch (requestError) {
      setSessionActionError(requestError instanceof Error ? requestError.message : 'Could not refresh active sessions.');
    } finally {
      setIsLoadingActiveSessions(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    getChargingSessions('active')
      .then((sessions) => { if (mounted) setActiveSessions(sessions); })
      .catch((requestError: unknown) => { if (mounted) setSessionActionError(requestError instanceof Error ? requestError.message : 'Could not refresh active sessions.'); })
      .finally(() => { if (mounted) setIsLoadingActiveSessions(false); });
    return () => { mounted = false; };
  }, []);

  async function handleStartSession(chargerId: number) {
    setStartingSessionId(chargerId);
    setSessionActionError('');
    setSessionActionMessage('');
    try {
      await startChargingSession(chargerId);
      await Promise.all([model.refresh(), refreshActiveSessions()]);
    } catch (requestError) {
      setSessionActionError(requestError instanceof Error ? requestError.message : 'Could not start this charging session.');
    } finally {
      setStartingSessionId(null);
    }
  }

  async function handleEndSession(session: ChargingSession) {
    const rawEnergy = finalEnergyBySession[session.id] ?? '0';
    const energyKwh = Number(rawEnergy);
    if (!Number.isFinite(energyKwh) || energyKwh < 0) {
      setSessionActionError('Enter a valid final energy of 0 kWh or more.');
      return;
    }
    setEndingSessionId(session.id);
    setSessionActionError('');
    setSessionActionMessage('');
    try {
      await endChargingSession(session.id, energyKwh);
      await Promise.all([model.refresh(), refreshActiveSessions()]);
      setSessionActionMessage(energyKwh > 0
        ? 'Session ended. Open Charging Sessions to review the amount and continue to payment.'
        : 'Session ended. No energy was recorded, so no payment is due.');
    } catch (requestError) {
      setSessionActionError(requestError instanceof Error ? requestError.message : 'Could not end this charging session.');
    } finally {
      setEndingSessionId(null);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>‹  Stations</Text>
          </Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>CHARGER INVENTORY</Text>
          <Text style={styles.title}>{model.station?.name ?? 'Station chargers'}</Text>
          <Text style={styles.subtitle}>{model.station?.address ?? 'Loading station details…'}</Text>
        </View>

        <View style={styles.summaryCard}>
          <Text style={styles.summaryValue}>{model.chargers.length}{model.station ? ` / ${model.station.charger_count}` : ''}</Text>
          <Text style={styles.summaryLabel}>chargers registered / planned capacity</Text>
          {model.station ? (
            <>
              <Text style={styles.summaryDetail}>Planned capacity: {model.station.charger_count} {model.station.charger_count === 1 ? 'charger' : 'chargers'}</Text>
              <Text style={styles.summaryDetail}>Tariff: RM {model.station.tariff_per_kwh.toFixed(2)} / kWh</Text>
            </>
          ) : null}
        </View>

        <Pressable accessibilityRole="button" disabled={model.isAtCapacity} onPress={model.startCreate} style={[styles.addButton, model.isAtCapacity && styles.addButtonDisabled]}>
          <Text style={styles.addButtonText}>{model.isAtCapacity ? 'Station capacity reached' : '＋  Add charger'}</Text>
        </Pressable>

        {model.isAtCapacity ? <Text style={styles.capacityHint}>Increase planned capacity on the station details before adding another charger.</Text> : null}

        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        {sessionActionError ? <Text accessibilityRole="alert" style={styles.error}>{sessionActionError}</Text> : null}
        {sessionActionMessage ? <Text style={styles.success}>{sessionActionMessage}</Text> : null}

        {model.formVisible ? (
          <View style={styles.formCard}>
            <Text style={styles.cardTitle}>{model.editingId === null ? 'New charger' : 'Edit charger'}</Text>
            <Text style={styles.label}>Charger code</Text>
            <TextInput
              accessibilityLabel="Charger code"
              autoCapitalize="none"
              onChangeText={(value) => model.setFormField('code', value)}
              placeholder="For example, CH-001"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.code}
            />

            <Text style={styles.label}>Connector type</Text>
            <View style={styles.optionGrid}>
              {connectorTypes.map((connector) => {
                const selected = model.form.connectorType === connector;
                return (
                  <Pressable
                    key={connector}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => model.setFormField('connectorType', connector)}
                    style={[styles.option, selected && styles.optionSelected]}>
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{connector}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.label}>Maximum power (kW)</Text>
            <TextInput
              accessibilityLabel="Maximum power in kilowatts"
              keyboardType="decimal-pad"
              onChangeText={(value) => model.setFormField('maxPowerKw', value.replace(/[^0-9.]/g, ''))}
              placeholder="50"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.maxPowerKw}
            />

            <Text style={styles.label}>Status</Text>
            <View style={styles.optionGrid}>
              {chargerStatuses.map((status) => {
                const selected = model.form.status === status;
                return (
                  <Pressable
                    key={status}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => model.setFormField('status', status)}
                    style={[styles.option, selected && styles.optionSelected]}>
                    <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{titleCase(status)}</Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.formActions}>
              <Pressable accessibilityRole="button" disabled={model.isSaving} onPress={model.cancelForm} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={model.isSaving} onPress={() => { void model.saveForm(); }} style={styles.saveButton}>
                <Text style={styles.saveText}>{model.isSaving ? 'Saving…' : model.editingId === null ? 'Save charger' : 'Save changes'}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.listHeading}>
          <Text style={styles.sectionTitle}>Chargers</Text>
          {!model.isLoading ? <Text style={styles.count}>{model.chargers.length} total</Text> : null}
        </View>

        {model.isLoading ? <Text style={styles.emptyText}>Loading chargers…</Text> : null}
        {!model.isLoading && model.chargers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No chargers registered</Text>
            <Text style={styles.emptyText}>Add a charger to record its connector, power rating, and status.</Text>
          </View>
        ) : null}

        {model.chargers.map((charger) => {
          const activeSession = activeSessions.find((session) => session.charger?.id === charger.id && session.status === 'active' && !session.ended_at);
          return (
            <View key={charger.id} style={styles.chargerCard}>
              <View style={styles.chargerTop}>
                <View>
                  <Text style={styles.chargerCode}>{charger.code}</Text>
                  <Text style={styles.connector}>{charger.connector_type} connector</Text>
                </View>
                <View style={[styles.statusBadge, { backgroundColor: statusColors[charger.status].background }]}>
                  <Text style={[styles.statusBadgeText, { color: statusColors[charger.status].foreground }]}>{titleCase(charger.status)}</Text>
                </View>
              </View>
              <Text style={styles.power}>{charger.max_power_kw} kW maximum power</Text>
              {activeSession ? (
                <View style={styles.activeSessionControls}>
                  <Text style={styles.activeSessionText}>Session active · enter final energy to end</Text>
                  <View style={styles.endSessionRow}>
                    <TextInput
                      accessibilityLabel={`Final energy for ${charger.code} in kilowatt-hours`}
                      editable={endingSessionId !== activeSession.id}
                      keyboardType="decimal-pad"
                      onChangeText={(value) => setFinalEnergyBySession((current) => ({ ...current, [activeSession.id]: value.replace(/[^0-9.]/g, '') }))}
                      placeholder="Final energy (kWh)"
                      placeholderTextColor="#9AA69F"
                      style={styles.energyInput}
                      value={finalEnergyBySession[activeSession.id] ?? '0'}
                    />
                    <Pressable accessibilityRole="button" disabled={endingSessionId === activeSession.id} onPress={() => { void handleEndSession(activeSession); }} style={[styles.sessionButton, endingSessionId === activeSession.id && styles.disabledButton]}>
                      <Text style={styles.sessionButtonText}>{endingSessionId === activeSession.id ? 'Ending…' : 'End session'}</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  disabled={isLoadingActiveSessions || startingSessionId === charger.id || charger.status === 'offline' || charger.status === 'maintenance'}
                  onPress={() => { void handleStartSession(charger.id); }}
                  style={[styles.sessionButton, (isLoadingActiveSessions || startingSessionId === charger.id || charger.status === 'offline' || charger.status === 'maintenance') && styles.disabledButton]}>
                  <Text style={styles.sessionButtonText}>{startingSessionId === charger.id ? 'Starting…' : isLoadingActiveSessions ? 'Checking session…' : 'Start session'}</Text>
                </Pressable>
              )}
              {model.confirmingDeleteId === charger.id ? (
                <View style={styles.deleteConfirm}>
                  <Text style={styles.confirmText}>Delete this charger?</Text>
                  <Pressable accessibilityRole="button" disabled={model.deletingId === charger.id} onPress={() => { void model.confirmDelete(charger.id); }}>
                    <Text style={styles.deleteConfirmText}>{model.deletingId === charger.id ? 'Deleting…' : 'Confirm'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => model.askToDelete(charger.id)}>
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.actions}>
                  <Pressable accessibilityRole="button" onPress={() => model.startEdit(charger)}>
                    <Text style={styles.editText}>Edit charger</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => model.askToDelete(charger.id)}>
                    <Text style={styles.deleteText}>Delete</Text>
                  </Pressable>
                </View>
              )}
            </View>
          );
        })}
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
  titleBlock: { marginTop: 28, marginBottom: 17 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 26, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  summaryCard: { alignItems: 'center', backgroundColor: '#EAF7EF', borderRadius: 15, padding: 15, marginBottom: 14 },
  summaryValue: { color: green, fontSize: 27, fontWeight: '800' },
  summaryLabel: { color: ink, fontSize: 12, fontWeight: '700', marginTop: 1 },
  summaryDetail: { color: muted, fontSize: 10, marginTop: 5 },
  addButton: { minHeight: 48, borderRadius: 12, backgroundColor: green, alignItems: 'center', justifyContent: 'center', marginBottom: 15 },
  addButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  addButtonDisabled: { backgroundColor: '#93A69A' },
  capacityHint: { color: muted, fontSize: 11, lineHeight: 16, textAlign: 'center', marginTop: -8, marginBottom: 14 },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 14 },
  success: { color: '#167247', backgroundColor: '#EAF7EF', borderRadius: 10, padding: 12, fontSize: 11, lineHeight: 16, marginBottom: 14 },
  formCard: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 17, marginBottom: 20 },
  cardTitle: { color: ink, fontSize: 18, fontWeight: '700', marginBottom: 16 },
  label: { color: ink, fontSize: 12, fontWeight: '700', marginBottom: 7 },
  input: { minHeight: 45, borderRadius: 10, borderWidth: 1.3, borderColor: '#BDE9D9', backgroundColor: '#F8FFFB', paddingHorizontal: 12, color: ink, fontSize: 13, marginBottom: 14 },
  optionGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 15 },
  option: { borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 11 },
  optionSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  optionText: { color: muted, fontSize: 11, fontWeight: '600' },
  optionTextSelected: { color: green },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 3 },
  cancelButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14 },
  cancelText: { color: muted, fontSize: 12, fontWeight: '600' },
  saveButton: { minHeight: 42, backgroundColor: green, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  saveText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 11 },
  sectionTitle: { color: ink, fontSize: 17, fontWeight: '700' },
  count: { color: muted, fontSize: 11 },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E5ECE7', padding: 19, alignItems: 'center' },
  emptyTitle: { color: ink, fontSize: 15, fontWeight: '700' },
  emptyText: { color: muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 5 },
  chargerCard: { borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 16, marginBottom: 11 },
  chargerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chargerCode: { color: ink, fontSize: 15, fontWeight: '700' },
  connector: { color: muted, fontSize: 11, marginTop: 4 },
  statusBadge: { borderRadius: 10, paddingVertical: 4, paddingHorizontal: 8 },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },
  power: { color: ink, fontSize: 11, fontWeight: '600', marginTop: 12 },
  sessionButton: { alignSelf: 'flex-start', minHeight: 35, justifyContent: 'center', borderRadius: 9, backgroundColor: '#EAF7EF', paddingHorizontal: 11, marginTop: 11 },
  sessionButtonText: { color: green, fontSize: 11, fontWeight: '700' },
  disabledButton: { opacity: 0.55 },
  activeSessionControls: { marginTop: 10 },
  activeSessionText: { color: muted, fontSize: 10, marginBottom: 7 },
  endSessionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  energyInput: { flex: 1, minHeight: 38, borderRadius: 9, borderWidth: 1, borderColor: '#BDE9D9', backgroundColor: '#F8FFFB', paddingHorizontal: 10, color: ink, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 20, borderTopWidth: 1, borderTopColor: '#EEF2EF', marginTop: 13, paddingTop: 11 },
  editText: { color: green, fontSize: 11, fontWeight: '700' },
  deleteText: { color: '#C62828', fontSize: 11, fontWeight: '600' },
  deleteConfirm: { flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#EEF2EF', marginTop: 13, paddingTop: 11 },
  confirmText: { flex: 1, color: ink, fontSize: 11, fontWeight: '600' },
  deleteConfirmText: { color: '#C62828', fontSize: 11, fontWeight: '700' },
});
