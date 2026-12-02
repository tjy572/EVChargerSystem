import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDashboardRoute } from '@/services/auth';
import type { ChargerPriority } from '@/services/chargers';
import { formatMalaysiaDateTime } from '@/services/date-time';
import type { Station } from '@/services/stations';
import { DlmNavigation } from '@/components/dlm-navigation';
import { useDlm } from '@/viewmodels/use-dlm';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const priorities: ChargerPriority[] = ['high', 'medium', 'low'];
const priorityWeight: Record<ChargerPriority, number> = { high: 3, medium: 2, low: 1 };
function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function statusStyle(status: string) {
  if (status === 'charging') return styles.statusCharging;
  if (status === 'available') return styles.statusAvailable;
  return styles.statusUnavailable;
}

function getPowerAllocations(chargers: ReturnType<typeof useDlm>['chargers'], limitKw: number | null) {
  const active = chargers.filter((charger) => charger.status === 'charging');
  const allocations = new Map<number, number>(active.map((charger) => [charger.id, 0]));
  let remaining = Math.min(limitKw ?? Number.POSITIVE_INFINITY, active.reduce((sum, charger) => sum + Number(charger.max_power_kw || 0), 0));
  let candidates = [...active];

  while (candidates.length > 0 && remaining > 0.001) {
    const weightTotal = candidates.reduce((sum, charger) => sum + priorityWeight[charger.priority], 0);
    let distributed = 0;
    const nextCandidates = candidates.filter((charger) => {
      const current = allocations.get(charger.id) ?? 0;
      const weightedShare = remaining * priorityWeight[charger.priority] / weightTotal;
      const amount = Math.min(weightedShare, Math.max(0, Number(charger.max_power_kw) - current));
      allocations.set(charger.id, current + amount);
      distributed += amount;
      return current + amount < Number(charger.max_power_kw) - 0.001;
    });
    if (distributed < 0.001) break;
    remaining = Math.max(0, remaining - distributed);
    candidates = nextCandidates;
  }

  return allocations;
}

export default function DlmScreen() {
  const model = useDlm();
  const [selectedStationId, setSelectedStationId] = useState<number | null>(null);
  const [limitDraft, setLimitDraft] = useState<{ stationId: number; value: string } | null>(null);
  const [isSavingLimit, setIsSavingLimit] = useState(false);
  const [localError, setLocalError] = useState('');
  const [readingErrors, setReadingErrors] = useState<Record<number, string>>({});
  const [savedMessage, setSavedMessage] = useState('');
  const reportDays = 30;
  const [powerInputByCharger, setPowerInputByCharger] = useState<Record<number, string>>({});
  const [energyInputByCharger, setEnergyInputByCharger] = useState<Record<number, string>>({});
  const { chargers, loadStationData, powerData, refreshStationLive } = model;

  const selectedStation = model.stations.find((station) => station.id === selectedStationId) ?? model.stations[0];
  const stationId = selectedStation?.id;
  const limitInput = selectedStation
    ? limitDraft?.stationId === selectedStation.id
      ? limitDraft.value
      : selectedStation.site_power_limit_kw === null ? '' : String(selectedStation.site_power_limit_kw)
    : '';
  const stationChargers = stationId ? chargers.filter((charger) => charger.station_id === stationId) : [];
  const chargingChargers = stationChargers.filter((charger) => charger.status === 'charging');
  const combinedRating = chargingChargers.reduce((sum, charger) => sum + Number(charger.max_power_kw || 0), 0);
  const configuredLimit = selectedStation?.site_power_limit_kw ?? null;
  const allocatedPower = getPowerAllocations(chargingChargers, configuredLimit);
  const totalAllocated = [...allocatedPower.values()].reduce((sum, value) => sum + value, 0);
  const readingsByCharger = useMemo(() => {
    const result = new Map<number, NonNullable<typeof powerData>['data'][number]>();
    for (const reading of powerData?.data ?? []) {
      if (!result.has(reading.charger_id)) result.set(reading.charger_id, reading);
    }
    return result;
  }, [powerData]);
  const currentLoadKw = powerData?.current_load_kw ?? 0;

  useEffect(() => {
    if (stationId) void loadStationData(stationId, reportDays);
  }, [loadStationData, reportDays, stationId]);

  useEffect(() => {
    if (!stationId) return undefined;
    const timer = setInterval(() => { void refreshStationLive(stationId); }, 5000);
    return () => clearInterval(timer);
  }, [refreshStationLive, stationId]);

  function selectStation(station: Station) {
    setSelectedStationId(station.id);
    setLimitDraft({ stationId: station.id, value: station.site_power_limit_kw === null ? '' : String(station.site_power_limit_kw) });
    setLocalError('');
    setReadingErrors({});
    setSavedMessage('');
  }

  async function savePowerLimit() {
    if (!selectedStation) return;
    const trimmed = limitInput.trim();
    const parsed = trimmed === '' ? null : Number(trimmed);
    if (parsed !== null && (!Number.isFinite(parsed) || parsed <= 0 || parsed > 50000)) {
      setLocalError('Enter a site limit greater than 0 and no more than 100,000 kW, or clear the field to remove the limit.');
      setSavedMessage('');
      return;
    }

    setIsSavingLimit(true);
    setLocalError('');
    setSavedMessage('');
    try {
      await model.savePowerLimit(selectedStation.id, parsed);
      setSavedMessage(parsed === null ? 'Site power limit removed.' : 'Site power limit saved.');
    } catch (saveError) {
      setLocalError(saveError instanceof Error ? saveError.message : 'Could not save this site power limit.');
    } finally {
      setIsSavingLimit(false);
    }
  }

  async function saveReading(chargerId: number) {
    const powerText = powerInputByCharger[chargerId]?.trim() ?? '';
    const energyText = energyInputByCharger[chargerId]?.trim() ?? '';
    const powerKw = Number(powerText);
    const energyKwh = Number(energyText);
    if (!powerText || !energyText || !Number.isFinite(powerKw) || powerKw < 0 || !Number.isFinite(energyKwh) || energyKwh < 0) {
      setReadingErrors((current) => ({ ...current, [chargerId]: 'Enter valid power and energy readings, both 0 or higher.' }));
      return;
    }
    setReadingErrors((current) => ({ ...current, [chargerId]: '' }));
    setLocalError('');
    try {
      await model.recordReading(chargerId, powerKw, energyKwh);
      if (selectedStation) await model.loadStationData(selectedStation.id, reportDays);
      setSavedMessage('Power reading saved.');
    } catch (recordError) {
      setReadingErrors((current) => ({
        ...current,
        [chargerId]: recordError instanceof Error ? recordError.message : 'Could not save this power reading.',
      }));
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.replace(getDashboardRoute())} style={styles.backButton}>
            <Text style={styles.backText}>‹  Dashboard</Text>
          </Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>ENERGY OPERATIONS</Text>
          <Text style={styles.title}>Dynamic load management</Text>
          <Text style={styles.subtitle}>Monitor station power, view load distribution, and set charger priorities.</Text>
        </View>

        <DlmNavigation alerts={model.alerts} savingAlertId={model.savingAlertId} onAcknowledge={(alertId) => { void model.acknowledgeAlert(alertId); }} />

        <View style={styles.infoNote}>
          <View style={styles.infoDot} />
          <Text style={styles.infoText}>Power readings refresh every 5 seconds. Enter readings here while no meter is connected; a real charger or meter must send readings for automatic live monitoring. Priority allocation is currently a recommendation and does not control hardware.</Text>
        </View>

        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        {localError ? <Text accessibilityRole="alert" style={styles.error}>{localError}</Text> : null}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Choose a station</Text>
          <Pressable accessibilityRole="button" disabled={model.isLoading || model.isLoadingTelemetry} onPress={() => { void model.refresh(); if (selectedStation) void model.loadStationData(selectedStation.id, reportDays); }} style={styles.refreshButton}>
            <Text style={styles.refreshText}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text>
          </Pressable>
        </View>
        <View style={styles.stationPicker}>
          {model.stations.map((station) => {
            const selected = station.id === selectedStation?.id;
            return (
              <Pressable key={station.id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => selectStation(station)} style={[styles.stationChip, selected && styles.stationChipSelected]}>
                <Text numberOfLines={1} style={[styles.stationChipText, selected && styles.stationChipTextSelected]}>{station.name}</Text>
              </Pressable>
            );
          })}
        </View>

        {model.isLoading && model.stations.length === 0 ? <Text style={styles.helperText}>Loading stations and chargers…</Text> : null}
        {!model.isLoading && model.stations.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No stations to manage</Text>
            <Text style={styles.helperText}>Add a station and chargers first to record power readings and view its load report.</Text>
          </View>
        ) : null}

        {selectedStation ? (
          <>
            <View style={styles.stationHeading}>
              <Text style={styles.stationName}>{selectedStation.name}</Text>
              <Text style={styles.stationAddress}>{selectedStation.address}</Text>
            </View>

            <View style={styles.limitCard}>
              <Text style={styles.cardTitle}>Station supply limit</Text>
              <Text style={styles.cardSubtitle}>Maximum power available to this station, in kW</Text>
              <View style={styles.limitInputRow}>
                <TextInput
                  accessibilityLabel="Station power limit in kilowatts"
                  keyboardType="decimal-pad"
                  onChangeText={(value) => { setLimitDraft({ stationId: selectedStation.id, value: value.replace(/[^0-9.]/g, '') }); setSavedMessage(''); }}
                  placeholder="Not set"
                  placeholderTextColor="#9AA69F"
                  style={styles.limitInput}
                  value={limitInput}
                />
                <Text style={styles.unit}>kW</Text>
                <Pressable accessibilityRole="button" disabled={isSavingLimit} onPress={() => { void savePowerLimit(); }} style={[styles.saveLimitButton, isSavingLimit && styles.disabledButton]}>
                  <Text style={styles.saveLimitText}>{isSavingLimit ? 'Saving…' : 'Save'}</Text>
                </Pressable>
              </View>
              {savedMessage ? <Text style={styles.successText}>{savedMessage}</Text> : null}
              <Text style={styles.helperText}>Leave blank and save to remove the limit. The saved limit is stored with this station.</Text>
            </View>

            <View style={styles.metricsGrid}>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>Station power now</Text>
                <Text style={styles.metricValue}>{currentLoadKw.toFixed(1)} kW</Text>
                <Text style={styles.metricDetail}>{model.powerData?.last_recorded_at ? `Updated ${formatMalaysiaDateTime(model.powerData.last_recorded_at)}` : 'No power readings yet'}</Text>
              </View>
              <View style={styles.metricCard}>
                <Text style={styles.metricLabel}>Available capacity</Text>
                <Text style={styles.metricValue}>{model.powerData?.available_capacity_kw === null || model.powerData?.available_capacity_kw === undefined ? '—' : `${model.powerData.available_capacity_kw.toFixed(1)} kW`}</Text>
                <Text style={styles.metricDetail}>{configuredLimit === null ? 'Set the station limit below' : `of ${configuredLimit.toFixed(1)} kW`}</Text>
              </View>
              <View style={styles.metricCardWide}>
                <Text style={styles.metricLabel}>Priority allocation recommendation</Text>
                <Text style={styles.metricValue}>{totalAllocated.toFixed(1)} kW</Text>
                <Text style={styles.metricDetail}>{chargingChargers.length} chargers marked Charging · combined ratings {combinedRating.toFixed(1)} kW</Text>
              </View>
            </View>

            <View style={styles.listHeader}>
              <View>
                <Text style={styles.sectionTitle}>Load distribution and charging priority</Text>
                <Text style={styles.sectionSubtitle}>Measured usage, recommended share, and priority for each charger</Text>
              </View>
              <Text style={styles.count}>{stationChargers.length} total</Text>
            </View>

            {stationChargers.length === 0 ? <Text style={styles.helperText}>No chargers are registered at this station yet.</Text> : stationChargers.map((charger) => {
              const isCharging = charger.status === 'charging';
              const isSaving = model.savingChargerId === charger.id;
              return (
                <View key={charger.id} style={styles.chargerCard}>
                  <View style={styles.chargerTop}>
                    <View style={styles.chargerCopy}>
                      <Text style={styles.chargerCode}>{charger.code}</Text>
                      <Text numberOfLines={1} style={styles.stationAddress}>{charger.connector_type} · {Number(charger.max_power_kw).toFixed(1)} kW maximum</Text>
                    </View>
                    <Text style={[styles.statusBadge, statusStyle(charger.status)]}>{titleCase(charger.status)}</Text>
                  </View>
                  <View style={styles.allocationLine}>
                    <View>
                      <Text style={styles.allocationLabel}>Measured now</Text>
                      <Text style={styles.allocationValue}>{readingsByCharger.get(charger.id)?.power_kw.toFixed(1) ?? '—'} kW</Text>
                    </View>
                    <View style={styles.allocationRight}>
                      <Text style={styles.allocationLabel}>{isCharging ? 'Suggested share' : 'Suggested share while idle'}</Text>
                      <Text style={styles.allocationValue}>{(allocatedPower.get(charger.id) ?? 0).toFixed(1)} kW</Text>
                    </View>
                  </View>
                  <Text style={styles.readingAge}>{readingsByCharger.get(charger.id)?.recorded_at ? `Last reading ${formatMalaysiaDateTime(readingsByCharger.get(charger.id)!.recorded_at)}` : 'No reading recorded yet'}</Text>
                  <Text style={styles.priorityLabel}>Enter a power reading</Text>
                  <View style={styles.readingInputRow}>
                    <TextInput accessibilityLabel={`${charger.code} power in kilowatts`} keyboardType="decimal-pad" onChangeText={(value) => { setPowerInputByCharger((current) => ({ ...current, [charger.id]: value.replace(/[^0-9.]/g, '') })); setReadingErrors((current) => ({ ...current, [charger.id]: '' })); }} placeholder="Power kW" placeholderTextColor="#9AA69F" style={styles.readingInput} value={powerInputByCharger[charger.id] ?? ''} />
                    <TextInput accessibilityLabel={`${charger.code} energy since the previous reading in kilowatt-hours`} keyboardType="decimal-pad" onChangeText={(value) => { setEnergyInputByCharger((current) => ({ ...current, [charger.id]: value.replace(/[^0-9.]/g, '') })); setReadingErrors((current) => ({ ...current, [charger.id]: '' })); }} placeholder="Energy since last (kWh)" placeholderTextColor="#9AA69F" style={styles.readingInput} value={energyInputByCharger[charger.id] ?? ''} />
                    <Pressable accessibilityRole="button" disabled={model.savingReadingChargerId === charger.id} onPress={() => { void saveReading(charger.id); }} style={[styles.readingButton, model.savingReadingChargerId === charger.id && styles.disabledButton]}>
                      <Text style={styles.saveLimitText}>{model.savingReadingChargerId === charger.id ? 'Saving…' : 'Record'}</Text>
                    </Pressable>
                  </View>
                  {readingErrors[charger.id] ? <Text accessibilityRole="alert" style={styles.readingError}>{readingErrors[charger.id]}</Text> : null}
                  <Text style={styles.readingAge}>Manual input is for development; a meter integration is needed for automatic readings.</Text>
                  <Text style={styles.priorityLabel}>Priority</Text>
                  <View style={styles.priorityRow}>
                    {priorities.map((priority) => {
                      const selected = charger.priority === priority;
                      return (
                        <Pressable
                          key={priority}
                          accessibilityRole="button"
                          accessibilityState={{ selected, disabled: isSaving }}
                          disabled={isSaving}
                          onPress={() => { void model.changePriority(charger.id, priority); }}
                          style={[styles.priorityButton, selected && styles.priorityButtonSelected]}>
                          <Text style={[styles.priorityText, selected && styles.priorityTextSelected]}>{titleCase(priority)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </>
        ) : null}

        <View style={styles.footerNote}>
          <Text style={styles.footerTitle}>Reading and allocation details</Text>
            <Text style={styles.footerText}>The screen checks for new readings every 5 seconds and calculates station usage from each charger’s latest reading. Peak alerts use an 80% warning threshold and a critical threshold at the site limit. High, medium and low priorities use 3:2:1 weights for a suggested allocation. Until a charger or meter is connected, readings must be entered manually; suggested shares do not change physical charger output.</Text>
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
  titleBlock: { marginTop: 26, marginBottom: 16 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 26, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  infoNote: { minHeight: 48, flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 11, backgroundColor: '#EAF7EF', paddingHorizontal: 12, paddingVertical: 10, marginBottom: 17 },
  infoDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: green, marginTop: 4 },
  infoText: { flex: 1, color: '#326849', fontSize: 10, lineHeight: 15, fontWeight: '600' },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitle: { color: ink, fontSize: 16, fontWeight: '700' },
  refreshButton: { padding: 6 },
  refreshText: { color: green, fontSize: 11, fontWeight: '700' },
  stationPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  stationChip: { maxWidth: '100%', borderRadius: 18, borderWidth: 1, borderColor: '#DCE9DF', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8 },
  stationChipSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  stationChipText: { color: muted, fontSize: 10, fontWeight: '600' },
  stationChipTextSelected: { color: green, fontWeight: '800' },
  stationHeading: { marginBottom: 12 },
  stationName: { color: ink, fontSize: 17, fontWeight: '800' },
  stationAddress: { color: muted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  limitCard: { borderRadius: 15, borderWidth: 1, borderColor: '#E5ECE7', backgroundColor: '#FFFFFF', padding: 14, marginBottom: 12 },
  cardTitle: { color: ink, fontSize: 14, fontWeight: '700' },
  cardSubtitle: { color: muted, fontSize: 10, marginTop: 4 },
  limitInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  limitInput: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: '#B6E4D0', borderRadius: 9, backgroundColor: '#F8FCF9', paddingHorizontal: 11, color: ink, fontSize: 13 },
  unit: { color: muted, fontSize: 11, fontWeight: '700' },
  saveLimitButton: { minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: green, paddingHorizontal: 17 },
  saveLimitText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  disabledButton: { opacity: 0.6 },
  successText: { color: green, fontSize: 10, fontWeight: '700', marginTop: 8 },
  helperText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', paddingVertical: 8 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
  metricCard: { flex: 1, minWidth: '46%', minHeight: 98, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 13 },
  metricCardWide: { width: '100%', borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 13 },
  metricLabel: { color: muted, fontSize: 10, fontWeight: '600' },
  metricValue: { color: ink, fontSize: 22, fontWeight: '800', marginTop: 8 },
  metricDetail: { color: green, fontSize: 9, lineHeight: 14, marginTop: 4 },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionSubtitle: { color: muted, fontSize: 9, marginTop: 4 },
  count: { color: muted, fontSize: 10 },
  chargerCard: { borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 14, marginBottom: 10 },
  chargerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chargerCopy: { flex: 1 },
  chargerCode: { color: ink, fontSize: 13, fontWeight: '700' },
  statusBadge: { borderRadius: 15, overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 5, fontSize: 9, fontWeight: '800' },
  statusCharging: { color: '#1858B8', backgroundColor: '#E8F0FF' },
  statusAvailable: { color: green, backgroundColor: '#E8F6EE' },
  statusUnavailable: { color: '#68736D', backgroundColor: '#EEF1EF' },
  allocationLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F4F7F4', borderRadius: 9, padding: 10, marginTop: 11 },
  allocationRight: { alignItems: 'flex-end' },
  allocationLabel: { color: muted, fontSize: 10 },
  allocationValue: { color: green, fontSize: 13, fontWeight: '800' },
  readingAge: { color: muted, fontSize: 8, marginTop: 6 },
  readingInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  readingInput: { flex: 1, minWidth: 0, minHeight: 38, borderWidth: 1, borderColor: '#DCE9DF', borderRadius: 8, backgroundColor: '#F8FCF9', paddingHorizontal: 8, color: ink, fontSize: 10 },
  readingError: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 8, padding: 9, fontSize: 10, lineHeight: 14, marginTop: 7 },
  readingButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: green, paddingHorizontal: 11 },
  priorityLabel: { color: ink, fontSize: 10, fontWeight: '700', marginTop: 12, marginBottom: 7 },
  priorityRow: { flexDirection: 'row', gap: 7 },
  priorityButton: { flex: 1, minHeight: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DCE9DF', backgroundColor: '#FFFFFF' },
  priorityButtonSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  priorityText: { color: muted, fontSize: 10, fontWeight: '600' },
  priorityTextSelected: { color: green, fontWeight: '800' },
  emptyCard: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 18, alignItems: 'center', marginBottom: 12 },
  emptyTitle: { color: ink, fontSize: 13, fontWeight: '700' },
  footerNote: { backgroundColor: '#173126', borderRadius: 15, padding: 15, marginTop: 10 },
  footerTitle: { color: '#BFE8D2', fontSize: 11, fontWeight: '800' },
  footerText: { color: '#E0EAE4', fontSize: 10, lineHeight: 16, marginTop: 6 },
});
