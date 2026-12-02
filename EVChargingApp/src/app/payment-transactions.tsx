import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaymentNavigation } from '@/components/payment-navigation';
import { getDashboardRoute } from '@/services/auth';
import { formatMalaysiaDateTime } from '@/services/date-time';
import type { PaymentMethod, PaymentRecord, RefundRecord } from '@/services/charging-sessions';
import { usePaymentRecords } from '@/viewmodels/use-payment-records';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
type StatusFilter = 'all' | 'paid' | 'pending' | 'failed' | 'pending_refund' | 'refunded';
type Period = '30' | '90' | 'all';
const methods: { value: PaymentMethod | 'all'; label: string }[] = [
  { value: 'all', label: 'All methods' },
  { value: 'stripe_checkout', label: 'Stripe Checkout' },
  { value: 'fpx', label: 'FPX' },
  { value: 'card', label: 'Card' },
];

function methodLabel(method: PaymentMethod) {
  return methods.find((item) => item.value === method)?.label ?? method;
}

function findRefund(refunds: RefundRecord[], paymentId: number) {
  return refunds.find((refund) => refund.payment_id === paymentId);
}

function statusLabel(payment: PaymentRecord, refund?: RefundRecord) {
  if (payment.status === 'legacy_test') return 'Old test record';
  if (payment.status === 'pending') return 'Payment pending';
  if (payment.status === 'failed') return 'Payment failed';
  if (refund?.status === 'pending') return 'Refund pending';
  if (refund?.status === 'processing') return 'Refund processing';
  if (refund?.status === 'processed') return 'Refunded';
  if (refund?.status === 'legacy_test') return 'Old test refund record';
  if (refund?.status === 'failed') return 'Refund failed';
  return 'Paid';
}

function refundSummaryText(status: RefundRecord['status']): string {
  if (status === 'pending') return 'awaiting processing';
  if (status === 'processing') return 'being checked by Stripe';
  if (status === 'legacy_test') return 'old test record; not sent to Stripe';
  if (status === 'failed') return 'failed in Stripe test mode';
  return 'processed in Stripe test mode';
}

function TransactionCard({ payment, refund }: { payment: PaymentRecord; refund?: RefundRecord }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.cardMain}>
          <Text style={styles.station}>{payment.session?.station_name ?? 'Charging station'}</Text>
          <Text style={styles.subline}>{payment.reference} · Session CS-{payment.session?.id ?? '—'}</Text>
        </View>
        <Text style={[styles.status, refund?.status === 'processed' && styles.statusRefunded, (refund?.status === 'pending' || refund?.status === 'processing' || refund?.status === 'failed') && styles.statusPending]}>
          {statusLabel(payment, refund)}
        </Text>
      </View>
      <View style={styles.detailRow}>
        <Text style={styles.detail}>{payment.session?.charger_code ?? 'Charger'} · {methodLabel(payment.payment_method)}</Text>
        <Text style={styles.amount}>RM {payment.amount.toFixed(2)}</Text>
      </View>
      <Text style={styles.date}>{formatMalaysiaDateTime(payment.created_at)}</Text>
      {refund ? (
        <View style={styles.refundSummary}>
          <Text style={styles.refundText}>Refund RM {refund.amount.toFixed(2)} · {refundSummaryText(refund.status)}</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/refunds', params: { paymentId: String(payment.id) } })}>
            <Text style={styles.refundLink}>View</Text>
          </Pressable>
        </View>
      ) : payment.status === 'paid' ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/refunds', params: { paymentId: String(payment.id) } })} style={styles.actionButton}>
          <Text style={styles.actionText}>View details / request refund  →</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export default function PaymentTransactionsScreen() {
  const model = usePaymentRecords();
  const [search, setSearch] = useState('');
  const [method, setMethod] = useState<PaymentMethod | 'all'>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [period, setPeriod] = useState<Period>('30');

  const pendingRefunds = model.refunds.filter((refund) => refund.status === 'pending' || refund.status === 'processing').length;
  const processedRefunds = model.refunds.filter((refund) => refund.status === 'processed').length;
  const visible = useMemo(() => model.payments.filter((payment) => {
    const refund = findRefund(model.refunds, payment.id);
    const searchTarget = [payment.reference, payment.session?.station_name, payment.session?.charger_code, payment.session?.id]
      .join(' ').toLowerCase();
    const matchesSearch = searchTarget.includes(search.trim().toLowerCase());
    const matchesMethod = method === 'all' || payment.payment_method === method;
    const ageInDays = (model.loadedAt - new Date(payment.created_at).getTime()) / 86_400_000;
    const matchesPeriod = period === 'all' || (Number.isFinite(ageInDays) && ageInDays >= 0 && ageInDays <= Number(period));
    const matchesStatus = status === 'all'
      || (status === 'paid' && payment.status === 'paid' && !refund)
      || (status === 'pending' && payment.status === 'pending')
      || (status === 'failed' && payment.status === 'failed')
      || (status === 'pending_refund' && (refund?.status === 'pending' || refund?.status === 'processing'))
      || (status === 'refunded' && refund?.status === 'processed');
    return matchesSearch && matchesMethod && matchesStatus && matchesPeriod;
  }), [method, model.loadedAt, model.payments, model.refunds, period, search, status]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.replace(getDashboardRoute())} style={styles.backButton}><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>OPEN PAYMENT</Text>
          <Text style={styles.title}>Payment transactions</Text>
          <Text style={styles.subtitle}>Review payments processed in Stripe test mode and their refund status.</Text>
        </View>
        <PaymentNavigation />
        <View style={styles.testNotice}>
          <Text style={styles.testTitle}>Stripe test mode</Text>
          <Text style={styles.testText}>Payments and refunds are processed by Stripe’s sandbox. No real money moves.</Text>
        </View>
        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}

        <View style={styles.metrics}>
          <View style={styles.metric}><Text style={styles.metricLabel}>Transactions</Text><Text style={styles.metricValue}>{model.payments.length}</Text></View>
          <View style={styles.metric}><Text style={styles.metricLabel}>Paid · test mode</Text><Text style={styles.metricValue}>{model.payments.filter((payment) => payment.status === 'paid').length}</Text></View>
          <View style={styles.metric}><Text style={styles.metricLabel}>Refunds in progress</Text><Text style={styles.metricValue}>{pendingRefunds}</Text></View>
          <View style={styles.metric}><Text style={styles.metricLabel}>Refunded by Stripe · test</Text><Text style={styles.metricValue}>{processedRefunds}</Text></View>
        </View>

        <TextInput accessibilityLabel="Search payment transactions" onChangeText={setSearch} placeholder="Search reference, station, charger…" placeholderTextColor="#9AA69F" style={styles.search} value={search} />
        <View style={styles.chipRow}>
          {methods.map((item) => {
            const selected = item.value === method;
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
        <View style={styles.chipRow}>
          {([
            ['all', 'All statuses'],
            ['paid', 'Paid'],
            ['pending', 'Payment pending'],
            ['failed', 'Payment failed'],
            ['pending_refund', 'Refund pending'],
            ['refunded', 'Refunded'],
          ] as [StatusFilter, string][]).map(([value, label]) => {
            const selected = status === value;
            return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setStatus(value)} style={[styles.chip, selected && styles.chipSelected]}><Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text></Pressable>;
          })}
        </View>
        <View style={styles.listHeading}>
          <Text style={styles.sectionTitle}>Transaction records</Text>
          <Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }}><Text style={styles.refresh}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text></Pressable>
        </View>
        {model.isLoading && model.payments.length === 0 ? <Text style={styles.emptyText}>Loading transactions…</Text> : null}
        {!model.isLoading && visible.length === 0 ? <View style={styles.emptyCard}><Text style={styles.emptyTitle}>No matching transactions</Text><Text style={styles.emptyText}>Recorded payments will appear here after checkout.</Text></View> : null}
        {visible.map((payment) => <TransactionCard key={payment.id} payment={payment} refund={findRefund(model.refunds, payment.id)} />)}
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
  testNotice: { borderRadius: 12, backgroundColor: '#FFF4DE', padding: 12, marginVertical: 13 },
  testTitle: { color: '#805A10', fontSize: 11, fontWeight: '800' },
  testText: { color: '#6D5A34', fontSize: 10, lineHeight: 15, marginTop: 4 },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 14 },
  metric: { width: '48%', flexGrow: 1, minHeight: 77, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 11 },
  metricLabel: { color: muted, fontSize: 9, fontWeight: '600' },
  metricValue: { color: ink, fontSize: 20, fontWeight: '800', marginTop: 7 },
  search: { minHeight: 43, borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 10, backgroundColor: '#FFFFFF', paddingHorizontal: 12, color: ink, fontSize: 11, marginBottom: 9 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  chip: { borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, backgroundColor: '#FFFFFF', paddingVertical: 7, paddingHorizontal: 9 },
  chipSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  chipText: { color: muted, fontSize: 9, fontWeight: '600' },
  chipTextSelected: { color: green, fontWeight: '800' },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 10 },
  sectionTitle: { color: ink, fontSize: 15, fontWeight: '700' },
  refresh: { color: green, fontSize: 10, fontWeight: '700' },
  card: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 13, marginBottom: 9 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  cardMain: { flex: 1 },
  station: { color: ink, fontSize: 12, fontWeight: '700' },
  subline: { color: muted, fontSize: 9, marginTop: 4 },
  status: { color: green, backgroundColor: '#EAF7EF', borderRadius: 8, overflow: 'hidden', paddingVertical: 4, paddingHorizontal: 7, fontSize: 8, fontWeight: '700' },
  statusPending: { color: '#805A10', backgroundColor: '#FFF4DE' },
  statusRefunded: { color: '#59675F', backgroundColor: '#EEF1EF' },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 13 },
  detail: { color: muted, fontSize: 10 },
  amount: { color: green, fontSize: 15, fontWeight: '800' },
  date: { color: muted, fontSize: 9, marginTop: 7 },
  actionButton: { alignSelf: 'flex-start', backgroundColor: '#EAF7EF', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 10, marginTop: 11 },
  actionText: { color: green, fontSize: 9, fontWeight: '700' },
  refundSummary: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#EEF2EF', paddingTop: 9, marginTop: 10 },
  refundText: { color: muted, fontSize: 9 },
  refundLink: { color: green, fontSize: 10, fontWeight: '700' },
  emptyCard: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 18, alignItems: 'center' },
  emptyTitle: { color: ink, fontSize: 13, fontWeight: '700' },
  emptyText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', marginTop: 5 },
});
