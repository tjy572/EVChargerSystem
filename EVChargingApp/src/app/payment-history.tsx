import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaymentNavigation } from '@/components/payment-navigation';
import { getDashboardRoute } from '@/services/auth';
import { exportPaymentReceiptPdf } from '@/services/payment-exports';
import { formatMalaysiaDateTime } from '@/services/date-time';
import type { PaymentMethod, PaymentRecord } from '@/services/charging-sessions';
import { usePaymentRecords } from '@/viewmodels/use-payment-records';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
type Period = '30' | '90' | 'all';
const methodOptions: { value: PaymentMethod | 'all'; label: string }[] = [
  { value: 'all', label: 'All methods' },
  { value: 'stripe_checkout', label: 'Stripe Checkout' },
  { value: 'fpx', label: 'FPX' },
  { value: 'card', label: 'Card' },
];

function methodLabel(method: PaymentMethod) {
  return methodOptions.find((item) => item.value === method)?.label ?? method;
}

function dateText(value: string) {
  return formatMalaysiaDateTime(value);
}

function Receipt({ payment, refundStatus, isExporting, onShare }: { payment: PaymentRecord; refundStatus?: string; isExporting: boolean; onShare: () => void }) {
  return (
    <View style={styles.receiptCard}>
      <View style={styles.receiptTop}>
        <View style={styles.receiptCopy}>
          <Text style={styles.station}>{payment.session?.station_name ?? 'Charging station'}</Text>
          <Text style={styles.subline}>{payment.reference} · {payment.session?.charger_code ?? 'Charger'}</Text>
        </View>
        <Text style={styles.amount}>RM {payment.amount.toFixed(2)}</Text>
      </View>
      <View style={styles.receiptDetails}>
        <Text style={styles.detail}>Session CS-{payment.session?.id ?? '—'}</Text>
        <Text style={styles.detail}>{payment.session?.energy_kwh.toFixed(2) ?? '—'} kWh charged</Text>
        <Text style={styles.detail}>{methodLabel(payment.payment_method)} · {payment.status === 'paid' ? 'Paid' : payment.status === 'failed' ? 'Failed' : payment.status === 'legacy_test' ? 'Old test record' : 'Pending'}</Text>
      </View>
      <Text style={styles.date}>{dateText(payment.created_at)}</Text>
      {refundStatus ? <Text style={styles.refundStatus}>{refundStatus === 'pending' ? 'Refund request pending' : refundStatus === 'processing' ? 'Refund processing in Stripe' : refundStatus === 'failed' ? 'Refund failed in Stripe test mode' : refundStatus === 'legacy_test' ? 'Old test refund record' : 'Refund processed in Stripe test mode'}</Text> : null}
      <Pressable accessibilityRole="button" disabled={isExporting || payment.status !== 'paid'} onPress={onShare} style={styles.shareButton}>
        <Text style={styles.shareText}>{isExporting ? 'Preparing PDF…' : 'Download / share receipt PDF'}</Text>
      </Pressable>
    </View>
  );
}

export default function PaymentHistoryScreen() {
  const model = usePaymentRecords();
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState<PaymentMethod | 'all'>('all');
  const [period, setPeriod] = useState<Period>('30');
  const [exportingId, setExportingId] = useState<number | null>(null);
  const [exportError, setExportError] = useState('');

  const visible = useMemo(() => model.payments.filter((payment) => {
    const target = [payment.reference, payment.session?.station_name, payment.session?.charger_code, payment.session?.id]
      .join(' ').toLowerCase();
    const matchesSearch = target.includes(search.trim().toLowerCase());
    const matchesMethod = method === 'all' || payment.payment_method === method;
    const ageInDays = (model.loadedAt - new Date(payment.created_at).getTime()) / 86_400_000;
    const matchesPeriod = period === 'all' || (Number.isFinite(ageInDays) && ageInDays >= 0 && ageInDays <= Number(period));
    return matchesSearch && matchesMethod && matchesPeriod;
  }).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [method, model.loadedAt, model.payments, period, search]);

  async function shareReceipt(payment: PaymentRecord) {
    setExportingId(payment.id);
    setExportError('');
    try {
      const refund = model.refunds.find((item) => item.payment_id === payment.id);
      await exportPaymentReceiptPdf(payment, refund?.status);
    } catch (exportRequestError) {
      setExportError(exportRequestError instanceof Error ? exportRequestError.message : 'Could not create this receipt PDF.');
    } finally {
      setExportingId(null);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.replace(getDashboardRoute())} style={styles.backButton}><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>OPEN PAYMENT</Text>
          <Text style={styles.title}>Payment history</Text>
          <Text style={styles.subtitle}>Search past payments and export their receipts.</Text>
        </View>
        <PaymentNavigation />
        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        {exportError ? <Text accessibilityRole="alert" style={styles.error}>{exportError}</Text> : null}
        <TextInput accessibilityLabel="Search payment history" onChangeText={setSearch} placeholder="Search reference, station, charger…" placeholderTextColor="#9AA69F" style={styles.search} value={search} />
        <View style={styles.chipRow}>
          {methodOptions.map((item) => {
            const selected = method === item.value;
            return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setMethod(item.value)} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{item.label}</Text></Pressable>;
          })}
        </View>
        <View style={styles.chipRow}>
          {([
            ['30', 'Last 30 days'],
            ['90', 'Last 90 days'],
            ['all', 'All dates'],
          ] as [Period, string][]).map(([value, label]) => {
            const selected = period === value;
            return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setPeriod(value)} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text></Pressable>;
          })}
        </View>
        <View style={styles.listHeader}>
          <Text style={styles.sectionTitle}>Receipts ({visible.length})</Text>
          <Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }}><Text style={styles.refresh}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text></Pressable>
        </View>
        {model.isLoading && model.payments.length === 0 ? <Text style={styles.emptyText}>Loading payment history…</Text> : null}
        {!model.isLoading && visible.length === 0 ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No payment history yet</Text><Text style={styles.emptyText}>Receipts appear here after a Stripe test payment completes.</Text></View> : null}
        {visible.map((payment) => {
          const refund = model.refunds.find((item) => item.payment_id === payment.id);
          return <Receipt key={payment.id} payment={payment} refundStatus={refund?.status} isExporting={exportingId === payment.id} onShare={() => { void shareReceipt(payment); }} />;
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
  titleBlock: { marginTop: 25, marginBottom: 12 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 26, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 11, lineHeight: 16, marginTop: 11 },
  search: { minHeight: 43, borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 12, color: ink, fontSize: 11, marginTop: 13, marginBottom: 9 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, backgroundColor: '#FFFFFF', paddingVertical: 7, paddingHorizontal: 9 },
  chipSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  chipText: { color: muted, fontSize: 9, fontWeight: '600' },
  chipTextSelected: { color: green, fontWeight: '800' },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 9 },
  sectionTitle: { color: ink, fontSize: 15, fontWeight: '700' },
  refresh: { color: green, fontSize: 10, fontWeight: '700' },
  receiptCard: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 13, marginBottom: 9 },
  receiptTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  receiptCopy: { flex: 1 },
  station: { color: ink, fontSize: 12, fontWeight: '700' },
  subline: { color: muted, fontSize: 9, marginTop: 4 },
  amount: { color: green, fontSize: 15, fontWeight: '800' },
  receiptDetails: { gap: 4, marginTop: 12, borderRadius: 9, backgroundColor: '#F4F7F4', padding: 10 },
  detail: { color: muted, fontSize: 9 },
  date: { color: muted, fontSize: 9, marginTop: 9 },
  refundStatus: { color: '#805A10', fontSize: 9, fontWeight: '700', marginTop: 6 },
  shareButton: { alignSelf: 'flex-start', borderRadius: 8, backgroundColor: '#EAF7EF', paddingVertical: 8, paddingHorizontal: 10, marginTop: 11 },
  shareText: { color: green, fontSize: 9, fontWeight: '700' },
  emptyCard: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 18, alignItems: 'center' },
  emptyTitle: { color: ink, fontSize: 13, fontWeight: '700' },
  emptyText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', padding: 12 },
});
