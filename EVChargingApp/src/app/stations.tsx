import { router } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { StationStatus } from '@/services/stations';
import { useStations } from '@/viewmodels/use-stations';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const statuses: StationStatus[] = ['active', 'inactive', 'maintenance'];
const statusStyles: Record<StationStatus, { backgroundColor: string; color: string }> = {
  active: { backgroundColor: '#EAF7EF', color: green },
  inactive: { backgroundColor: '#EEF1EF', color: '#67736C' },
  maintenance: { backgroundColor: '#FFF4DE', color: '#94650A' },
};

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export default function StationsScreen() {
  const model = useStations();

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>‹  Dashboard</Text>
          </Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>

        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>NETWORK OPERATIONS</Text>
          <Text style={styles.title}>Charging stations</Text>
          <Text style={styles.subtitle}>Add a station, keep its details up to date, and review its status.</Text>
        </View>

        <Pressable accessibilityRole="button" onPress={model.startCreate} style={styles.addButton}>
          <Text style={styles.addButtonText}>＋  Add station</Text>
        </Pressable>

        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}

        {model.formVisible ? (
          <View style={styles.formCard}>
            <Text style={styles.cardTitle}>{model.editingId === null ? 'New station' : 'Edit station'}</Text>
            <Text style={styles.label}>Station name</Text>
            <TextInput
              accessibilityLabel="Station name"
              onChangeText={(value) => model.setFormField('name', value)}
              placeholder="For example, Central Mall"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.name}
            />
            <Text style={styles.label}>Location</Text>
            <TextInput
              accessibilityLabel="Station location"
              onChangeText={(value) => model.setFormField('location', value)}
              placeholder="For example, Kuala Lumpur"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.location}
            />
            <Text style={styles.label}>Full address</Text>
            <TextInput
              accessibilityLabel="Full station address"
              onChangeText={(value) => model.setFormField('address', value)}
              placeholder="Street, city, state"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.address}
            />
            <Text style={styles.label}>Maximum capacity (kW)</Text>
            <TextInput
              accessibilityLabel="Station maximum electrical capacity in kilowatts"
              keyboardType="decimal-pad"
              onChangeText={(value) => model.setFormField('maxCapacityKw', value.replace(/[^0-9.]/g, ''))}
              placeholder="For example, 120"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.maxCapacityKw}
            />
            <Text style={styles.label}>Station type</Text>
            <TextInput
              accessibilityLabel="Station type"
              onChangeText={(value) => model.setFormField('stationType', value)}
              placeholder="For example, Public or Private"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.stationType}
            />
            <Text style={styles.label}>Number of chargers</Text>
            <TextInput
              accessibilityLabel="Number of chargers"
              keyboardType="number-pad"
              onChangeText={(value) => model.setFormField('chargerCount', value.replace(/[^0-9]/g, ''))}
              placeholder="1"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.chargerCount}
            />
            <Text style={styles.label}>Price per kWh (MYR)</Text>
            <TextInput
              accessibilityLabel="Station price per kilowatt-hour in Malaysian ringgit"
              keyboardType="decimal-pad"
              onChangeText={(value) => model.setFormField('tariffPerKwh', value.replace(/[^0-9.]/g, ''))}
              placeholder="1.30"
              placeholderTextColor="#9AA69F"
              style={styles.input}
              value={model.form.tariffPerKwh}
            />
            <Text style={styles.label}>Station status</Text>
            <View style={styles.statusOptions}>
              {statuses.map((status) => {
                const selected = model.form.status === status;
                return (
                  <Pressable
                    key={status}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => model.setFormField('status', status)}
                    style={[styles.statusOption, selected && styles.statusOptionSelected]}>
                    <Text style={[styles.statusOptionText, selected && styles.statusOptionTextSelected]}>{titleCase(status)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.formActions}>
              <Pressable accessibilityRole="button" disabled={model.isSaving} onPress={model.cancelForm} style={styles.cancelButton}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={model.isSaving} onPress={() => { void model.saveForm(); }} style={styles.saveButton}>
                <Text style={styles.saveText}>{model.isSaving ? 'Saving…' : model.editingId === null ? 'Save station' : 'Save changes'}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        <View style={styles.listHeading}>
          <Text style={styles.sectionTitle}>Your network</Text>
          {!model.isLoading ? <Text style={styles.count}>{model.stations.length} {model.stations.length === 1 ? 'station' : 'stations'}</Text> : null}
        </View>

        {model.isLoading ? <Text style={styles.emptyText}>Loading stations…</Text> : null}
        {!model.isLoading && model.stations.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No stations yet</Text>
            <Text style={styles.emptyText}>Add your first station to start building your network.</Text>
          </View>
        ) : null}

        {model.stations.map((station) => (
          <View key={station.id} style={styles.stationCard}>
            <View style={styles.stationTop}>
              <Text style={styles.stationName}>{station.name}</Text>
              <View style={[styles.statusBadge, { backgroundColor: statusStyles[station.status].backgroundColor }]}>
                <Text style={[styles.statusBadgeText, { color: statusStyles[station.status].color }]}>{titleCase(station.status)}</Text>
              </View>
            </View>
            <Text style={styles.address}>{station.address}</Text>
            <Text style={styles.chargerCount}>{station.location} · {station.station_type} · {station.max_capacity_kw.toFixed(2)} kW max</Text>
            <Text style={styles.chargerCount}>Planned capacity: {station.charger_count} {station.charger_count === 1 ? 'charger' : 'chargers'}</Text>
              <Text style={styles.chargerCount}>Tariff: RM {station.tariff_per_kwh.toFixed(2)} / kWh</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/stations/[stationId]', params: { stationId: String(station.id) } })}
              style={styles.manageChargersButton}>
              <Text style={styles.manageChargersText}>Manage individual chargers  →</Text>
            </Pressable>
            {model.confirmingDeleteId === station.id ? (
              <View style={styles.deleteConfirm}>
                <Text style={styles.confirmText}>Delete this station?</Text>
                <Pressable accessibilityRole="button" disabled={model.deletingId === station.id} onPress={() => { void model.confirmDelete(station.id); }}>
                  <Text style={styles.deleteConfirmText}>{model.deletingId === station.id ? 'Deleting…' : 'Confirm'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => model.askToDelete(station.id)}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.stationActions}>
                <Pressable accessibilityRole="button" onPress={() => model.startEdit(station)}>
                  <Text style={styles.editText}>Edit details</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => model.askToDelete(station.id)}>
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
              </View>
            )}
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
  titleBlock: { marginTop: 28, marginBottom: 18 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 28, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 13, lineHeight: 19, marginTop: 6 },
  addButton: { minHeight: 48, borderRadius: 12, backgroundColor: green, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  addButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 14 },
  formCard: { borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 17, marginBottom: 20 },
  cardTitle: { color: ink, fontSize: 18, fontWeight: '700', marginBottom: 16 },
  label: { color: ink, fontSize: 12, fontWeight: '700', marginBottom: 7 },
  input: { minHeight: 45, borderRadius: 10, borderWidth: 1.3, borderColor: '#BDE9D9', backgroundColor: '#F8FFFB', paddingHorizontal: 12, color: ink, fontSize: 13, marginBottom: 14 },
  statusOptions: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  statusOption: { borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 11 },
  statusOptionSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  statusOptionText: { color: muted, fontSize: 11, fontWeight: '600' },
  statusOptionTextSelected: { color: green },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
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
  stationCard: { borderRadius: 15, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 16, marginBottom: 11 },
  stationTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  stationName: { flex: 1, color: ink, fontSize: 15, fontWeight: '700' },
  statusBadge: { borderRadius: 10, paddingVertical: 4, paddingHorizontal: 8 },
  statusBadgeText: { fontSize: 10, fontWeight: '700' },
  address: { color: muted, fontSize: 12, lineHeight: 18, marginTop: 8 },
  chargerCount: { color: ink, fontSize: 11, fontWeight: '600', marginTop: 9 },
  manageChargersButton: { alignSelf: 'flex-start', marginTop: 11, paddingVertical: 3 },
  manageChargersText: { color: green, fontSize: 11, fontWeight: '700' },
  stationActions: { flexDirection: 'row', gap: 20, borderTopWidth: 1, borderTopColor: '#EEF2EF', marginTop: 13, paddingTop: 11 },
  editText: { color: green, fontSize: 11, fontWeight: '700' },
  deleteText: { color: '#C62828', fontSize: 11, fontWeight: '600' },
  deleteConfirm: { flexDirection: 'row', alignItems: 'center', gap: 16, borderTopWidth: 1, borderTopColor: '#EEF2EF', marginTop: 13, paddingTop: 11 },
  confirmText: { flex: 1, color: ink, fontSize: 11, fontWeight: '600' },
  deleteConfirmText: { color: '#C62828', fontSize: 11, fontWeight: '700' },
});
