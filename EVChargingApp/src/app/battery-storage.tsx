import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { addBattery, updateBattery, updateBatteryConnection, type Battery } from '@/services/bess';
import { BatteryStatusCard, BessPage, Button, Card, ErrorMessage, Field, Section, SelectChips, StationChips, bessColors } from '@/components/bess-ui';
import { useBess } from '@/viewmodels/use-bess';

export default function BatteryStorageScreen() {
  const model = useBess();
  const [stationId, setStationId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [soc, setSoc] = useState('0');
  const [connectionStatus, setConnectionStatus] = useState<'online' | 'offline' | 'faulty'>('offline');
  const [busy, setBusy] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingBattery, setEditingBattery] = useState<Battery | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const station = model.stations.find((item) => item.id === stationId) ?? model.stations[0];
  const batteries = model.batteries.filter((item) => item.station_id === station?.id);
  async function submit() {
    const parsedCapacity = Number(capacity); const parsedSoc = Number(soc);
    if (!station || !name.trim() || !Number.isFinite(parsedCapacity) || parsedCapacity <= 0 || !Number.isFinite(parsedSoc) || parsedSoc < 0 || parsedSoc > 100) { setError('Choose a station and enter a battery name, capacity above 0 kWh, and charge from 0% to 100%.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      const values = { battery_name: name.trim(), capacity_kwh: parsedCapacity, state_of_charge: parsedSoc, connection_status: connectionStatus };
      if (editingBattery) await updateBattery(editingBattery.battery_id, values);
      else await addBattery(station.id, values);
      setName(''); setCapacity(''); setSoc('0'); setConnectionStatus('offline'); setEditingBattery(null); setIsFormOpen(false); setMessage(editingBattery ? 'Battery details updated.' : 'Battery registered.'); await model.refresh();
    }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not save battery details.'); }
    finally { setBusy(false); }
  }
  return <BessPage eyebrow="ENERGY STORAGE" title="Battery energy storage" subtitle="View battery status and manage energy storage records across your stations.">
    <ErrorMessage>{model.error}</ErrorMessage>
    <Section title="Choose a station" right={model.isLoading ? 'Loading…' : `${batteries.length} batteries`} />
    <StationChips stations={model.stations} selectedId={station?.id ?? null} onSelect={(item) => setStationId(item.id)} />
    {!model.isLoading && model.stations.length === 0 ? <Card><Text style={{ color: bessColors.ink, fontWeight: '700' }}>No stations available</Text><Text style={{ color: bessColors.muted, fontSize: 11, marginTop: 6 }}>Create a charging station before adding a battery.</Text></Card> : null}
    {station ? <Button label="Add Battery" onPress={() => { setError(''); setMessage(''); setEditingBattery(null); setName(''); setCapacity(''); setSoc('0'); setConnectionStatus('offline'); setIsFormOpen(true); }} /> : null}
    {message ? <Text style={{ color: bessColors.green, fontSize: 11, marginBottom: 10, fontWeight: '700' }}>{message}</Text> : null}
    {station ? <>
      <Section title={station.name} right={`${batteries.length} registered`} />
      {batteries.length ? batteries.map((battery) => <View key={battery.battery_id}><BatteryStatusCard battery={battery} /><Card><Button label="Edit battery" secondary onPress={() => { setEditingBattery(battery); setName(battery.battery_name); setCapacity(String(battery.capacity_kwh)); setSoc(String(battery.state_of_charge)); setConnectionStatus(battery.connection_status); setError(''); setMessage(''); setIsFormOpen(true); }} /><SelectChips label="Recorded connection status · software only" values={['online', 'offline', 'faulty'] as const} selected={battery.connection_status} onSelect={(value) => { void updateBatteryConnection(battery.battery_id, value).then(() => model.refresh(true)).catch((failure: unknown) => setError(failure instanceof Error ? failure.message : 'Could not update connection status.')); }} /></Card></View>) : <Card><Text style={{ color: bessColors.muted, fontSize: 11 }}>No batteries are registered at this station yet.</Text></Card>}
    </> : null}
    <Pressable onPress={() => { void model.refresh(); }} style={{ alignSelf: 'center', padding: 10 }}><Text style={{ color: bessColors.green, fontSize: 12, fontWeight: '700' }}>Refresh battery data</Text></Pressable>
    <Modal visible={isFormOpen} transparent animationType="fade" onRequestClose={() => { if (!busy) setIsFormOpen(false); }}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 20, backgroundColor: 'rgba(13, 24, 18, 0.48)' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close battery registration" onPress={() => { if (!busy) setIsFormOpen(false); }} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }} />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ maxHeight: '90%', borderRadius: 20, backgroundColor: '#F4F7F4', padding: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={{ color: bessColors.ink, fontSize: 19, fontWeight: '800' }}>{editingBattery ? 'Edit battery' : 'Register a battery'}</Text>
                <Text style={{ color: bessColors.muted, fontSize: 11, marginTop: 4 }}>For {station?.name ?? 'selected station'}</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" disabled={busy} onPress={() => setIsFormOpen(false)} style={{ paddingHorizontal: 8, paddingVertical: 3 }}><Text style={{ color: bessColors.muted, fontSize: 23 }}>×</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <ErrorMessage>{error}</ErrorMessage>
              <Card style={{ marginBottom: 0 }}>
                <Field label="Battery name" value={name} onChangeText={setName} placeholder="e.g. Site battery 1" />
                <Field label="Capacity (kWh)" value={capacity} onChangeText={setCapacity} placeholder="e.g. 100" keyboardType="decimal-pad" />
                <Field label="Current charge (%)" value={soc} onChangeText={setSoc} placeholder="0–100" keyboardType="decimal-pad" />
                <SelectChips label="Recorded connection status" values={['offline', 'online', 'faulty'] as const} selected={connectionStatus} onSelect={setConnectionStatus} />
                <Button label={busy ? 'Saving…' : editingBattery ? 'Save changes' : 'Register battery'} onPress={() => { void submit(); }} disabled={busy} />
                <Button label="Cancel" onPress={() => setIsFormOpen(false)} secondary disabled={busy} />
              </Card>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  </BessPage>;
}
