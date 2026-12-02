import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaymentNavigation } from '@/components/payment-navigation';
import { getDashboardRoute } from '@/services/auth';
import { exportRevenueReportPdf } from '@/services/payment-exports';
import { formatMalaysiaCalendarDate } from '@/services/date-time';
import type { PaymentMethod } from '@/services/charging-sessions';
import { usePaymentRecords } from '@/viewmodels/use-payment-records';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const dayMilliseconds = 86_400_000;
type Period = '7' | '30' | '90';
const periodOptions: { value: Period; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
];
const methods: { value: PaymentMethod; label: string }[] = [
  { value: 'stripe_checkout', label: 'Stripe Checkout' },
  { value: 'fpx', label: 'FPX online banking' },
  { value: 'card', label: 'Card' },
];

export default function RevenueReportScreen() {
  const model = usePaymentRecords();
  const [period, setPeriod] = useState<Period>('30');
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const filtered = useMemo(() => model.payments.filter((payment) => {
    const age = (model.loadedAt - new Date(payment.created_at).getTime()) / 86_400_000;
    return payment.status === 'paid' && Number.isFinite(age) && age >= 0 && age < Number(period);
  }), [model.loadedAt, model.payments, period]);
  const refunds = model.refunds.filter((refund) => filtered.some((payment) => payment.id === refund.payment_id));
  const gross = filtered.reduce((sum, payment) => sum + payment.amount, 0);
  const refunded = refunds.filter((refund) => refund.status === 'processed').reduce((sum, refund) => sum + refund.amount, 0);
  const pendingRefundAmount = refunds.filter((refund) => refund.status === 'pending' || refund.status === 'processing').reduce((sum, refund) => sum + refund.amount, 0);
  const net = Math.max(0, gross - refunded);
  const average = filtered.length > 0 ? gross / filtered.length : 0;

  const methodTotals = methods.map((item) => ({
    ...item,
    total: filtered.filter((payment) => payment.payment_method === item.value).reduce((sum, payment) => sum + payment.amount, 0),
  }));
  const maxMethodTotal = Math.max(1, ...methodTotals.map((item) => item.total));
  const stationMap = new Map<string, number>();
  filtered.forEach((payment) => {
    const name = payment.session?.station_name ?? 'Unknown station';
    stationMap.set(name, (stationMap.get(name) ?? 0) + payment.amount);
  });
  const stationTotals = [...stationMap.entries()].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total).slice(0, 5);
  const maxStationTotal = Math.max(1, ...stationTotals.map((item) => item.total));
  const trendBuckets = useMemo(() => {
    const dayCount = Number(period);
    const bucketCount = period === '7' ? 7 : 6;
    const bucketDuration = (dayCount * dayMilliseconds) / bucketCount;
    const firstBucket = model.loadedAt - dayCount * dayMilliseconds;
    return Array.from({ length: bucketCount }, (_, index) => {
      const start = firstBucket + index * bucketDuration;
      const end = index === bucketCount - 1 ? model.loadedAt : start + bucketDuration;
      const amount = model.payments.reduce((sum, payment) => {
        if (payment.status !== 'paid') return sum;
        const createdAt = new Date(payment.created_at).getTime();
        const insideBucket = createdAt >= start && (index === bucketCount - 1 ? createdAt <= end : createdAt < end);
        return insideBucket ? sum + payment.amount : sum;
      }, 0);
      const label = period === '7'
        ? formatMalaysiaCalendarDate(start, { weekday: 'short' })
        : formatMalaysiaCalendarDate(start, { month: 'numeric', day: 'numeric' });
      return { label, amount };
    });
  }, [model.loadedAt, model.payments, period]);
  const maxTrendAmount = Math.max(0, ...trendBuckets.map((bucket) => bucket.amount));

  async function exportReport() {
    setIsExporting(true);
    setExportError('');
    try {
      await exportRevenueReportPdf({
        periodLabel: period === '7' ? 'Last 7 days' : `Last ${period} days`,
        netRevenue: net,
        transactionCount: filtered.length,
        refundedAmount: refunded,
        pendingRefundAmount,
        averageAmount: average,
        methodTotals,
        stationTotals,
      });
    } catch (exportRequestError) {
      setExportError(exportRequestError instanceof Error ? exportRequestError.message : 'Could not create this report PDF.');
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.replace(getDashboardRoute())} style={styles.backButton}><Text style={styles.backText}>‹  Dashboard</Text></Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>OPEN PAYMENT</Text>
          <Text style={styles.title}>Revenue report</Text>
          <Text style={styles.subtitle}>Review test payment performance by period, method, and station.</Text>
        </View>
        <PaymentNavigation />
        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        {exportError ? <Text accessibilityRole="alert" style={styles.error}>{exportError}</Text> : null}
        <View style={styles.periodRow}>
          {periodOptions.map((item) => {
            const selected = period === item.value;
            return <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setPeriod(item.value)} style={[styles.periodButton, selected && styles.periodButtonSelected]}><Text style={[styles.periodText, selected && styles.periodTextSelected]}>{item.label}</Text></Pressable>;
          })}
          <Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }} style={styles.refreshButton}><Text style={styles.refreshText}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text></Pressable>
        </View>
        <View style={styles.testNotice}>
          <Text style={styles.testTitle}>Test financial summary</Text>
          <Text style={styles.testText}>Net revenue subtracts only test refunds marked processed. Pending requests are separate. These figures are not a real settlement statement.</Text>
        </View>

        <View style={styles.metricsGrid}>
          <View style={styles.metricCardWide}><Text style={styles.metricLabel}>NET TEST REVENUE</Text><Text style={styles.mainValue}>RM {net.toFixed(2)}</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Successful transactions</Text><Text style={styles.metricValue}>{filtered.length}</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Processed refunds</Text><Text style={styles.metricValue}>RM {refunded.toFixed(2)}</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Average transaction</Text><Text style={styles.metricValue}>RM {average.toFixed(2)}</Text></View>
          <View style={styles.metricCard}><Text style={styles.metricLabel}>Refunds pending</Text><Text style={styles.metricValue}>RM {pendingRefundAmount.toFixed(2)}</Text></View>
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.sectionTitle}>Revenue trend</Text>
          <Text style={styles.sectionSubtitle}>
            Gross test payments (RM) · {period === '7' ? 'daily' : period === '30' ? 'five-day' : 'fifteen-day'} totals
          </Text>
          <View style={styles.trendChart}>
            {trendBuckets.map((bucket, index) => {
              const barHeight = maxTrendAmount > 0 ? Math.max(bucket.amount > 0 ? 3 : 0, (bucket.amount / maxTrendAmount) * 88) : 0;
              return (
                <View key={`${bucket.label}-${index}`} style={styles.trendColumn}>
                  <Text numberOfLines={1} style={styles.trendValue}>{bucket.amount > 0 ? bucket.amount.toFixed(0) : ''}</Text>
                  <View style={styles.trendTrack}>
                    <View style={[styles.trendBar, { height: barHeight }]} />
                  </View>
                  <Text numberOfLines={1} style={styles.trendLabel}>{bucket.label}</Text>
                </View>
              );
            })}
          </View>
          {filtered.length === 0 ? <Text style={styles.helperText}>The chart will fill in when payments are recorded in this period.</Text> : null}
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.sectionTitle}>Revenue by payment method</Text>
          <Text style={styles.sectionSubtitle}>Gross test payments in the selected period</Text>
          {methodTotals.map((item) => (
            <View key={item.value} style={styles.barItem}>
              <View style={styles.barLabelRow}><Text style={styles.barLabel}>{item.label}</Text><Text style={styles.barValue}>RM {item.total.toFixed(2)}</Text></View>
              <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.max(item.total > 0 ? 4 : 0, (item.total / maxMethodTotal) * 100)}%` }]} /></View>
            </View>
          ))}
          {filtered.length === 0 ? <Text style={styles.helperText}>Revenue bars will update after test transactions are recorded.</Text> : null}
        </View>

        <View style={styles.chartCard}>
          <Text style={styles.sectionTitle}>Revenue by station</Text>
          <Text style={styles.sectionSubtitle}>Top stations by gross test payments</Text>
          {stationTotals.length === 0 ? <Text style={styles.helperText}>No station revenue in this period.</Text> : stationTotals.map((item) => (
            <View key={item.name} style={styles.barItem}>
              <View style={styles.barLabelRow}><Text numberOfLines={1} style={styles.barLabel}>{item.name}</Text><Text style={styles.barValue}>RM {item.total.toFixed(2)}</Text></View>
              <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.max(4, (item.total / maxStationTotal) * 100)}%` }]} /></View>
            </View>
          ))}
        </View>

        <Pressable accessibilityRole="button" disabled={isExporting} onPress={() => { void exportReport(); }} style={[styles.shareButton, isExporting && styles.buttonDisabled]}><Text style={styles.shareText}>{isExporting ? 'Preparing PDF…' : 'Export / share PDF report'}</Text></Pressable>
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
  periodRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14, marginBottom: 10 },
  periodButton: { borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, backgroundColor: '#FFFFFF', paddingVertical: 8, paddingHorizontal: 10 },
  periodButtonSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  periodText: { color: muted, fontSize: 9, fontWeight: '600' },
  periodTextSelected: { color: green, fontWeight: '800' },
  refreshButton: { marginLeft: 'auto', padding: 7 },
  refreshText: { color: green, fontSize: 10, fontWeight: '700' },
  testNotice: { borderRadius: 12, backgroundColor: '#FFF4DE', padding: 12, marginBottom: 12 },
  testTitle: { color: '#805A10', fontSize: 11, fontWeight: '800' },
  testText: { color: '#6D5A34', fontSize: 10, lineHeight: 15, marginTop: 4 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginBottom: 12 },
  metricCardWide: { width: '100%', borderRadius: 14, backgroundColor: '#EAF7EF', padding: 14 },
  metricCard: { width: '48%', flexGrow: 1, minHeight: 81, borderRadius: 13, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 11 },
  metricLabel: { color: muted, fontSize: 9, fontWeight: '700' },
  mainValue: { color: green, fontSize: 25, fontWeight: '800', marginTop: 7 },
  metricValue: { color: ink, fontSize: 16, fontWeight: '800', marginTop: 9 },
  chartCard: { borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', padding: 14, marginBottom: 11 },
  sectionTitle: { color: ink, fontSize: 13, fontWeight: '700' },
  sectionSubtitle: { color: muted, fontSize: 9, marginTop: 4, marginBottom: 13 },
  trendChart: { height: 130, flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingTop: 9 },
  trendColumn: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end' },
  trendValue: { color: muted, fontSize: 7, height: 11, marginBottom: 3 },
  trendTrack: { width: 16, height: 88, borderRadius: 7, backgroundColor: '#EDF2EF', justifyContent: 'flex-end', overflow: 'hidden' },
  trendBar: { width: '100%', borderRadius: 7, backgroundColor: green },
  trendLabel: { color: muted, fontSize: 7, marginTop: 5 },
  barItem: { marginBottom: 11 },
  barLabelRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginBottom: 5 },
  barLabel: { flex: 1, color: ink, fontSize: 9 },
  barValue: { color: muted, fontSize: 9, fontWeight: '700' },
  barTrack: { height: 7, borderRadius: 4, backgroundColor: '#EDF2EF', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: green, borderRadius: 4 },
  helperText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', padding: 8 },
  shareButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: green, marginTop: 2 },
  buttonDisabled: { opacity: 0.65 },
  shareText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
});
