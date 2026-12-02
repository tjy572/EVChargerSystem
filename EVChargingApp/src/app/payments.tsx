import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaymentNavigation } from '@/components/payment-navigation';
import { getDashboardRoute } from '@/services/auth';
import type { ChargingSession } from '@/services/charging-sessions';
import { formatMalaysiaDateTime } from '@/services/date-time';
import { usePayments } from '@/viewmodels/use-payments';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
function dateLabel(value: string): string {
  return formatMalaysiaDateTime(value);
}

function durationLabel(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return 'Unavailable';
  const seconds = Math.max(0, Math.floor((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000));
  if (!Number.isFinite(seconds)) return 'Unavailable';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours ? `${hours}h ${minutes}m` : `${minutes} min`;
}

function CheckoutCard({
  session,
  selected,
  isProcessing,
  onCheckout,
}: {
  session: ChargingSession;
  selected: boolean;
  isProcessing: boolean;
  onCheckout: () => void;
}) {
  const rate = session.station?.tariff_per_kwh ?? 0;
  const total = Math.round(session.energy_kwh * rate * 100) / 100;
  const validAmount = session.energy_kwh > 0 && rate > 0 && total > 0;
  return (
    <View style={styles.card}>
      <View style={styles.cardHeading}>
        <View style={styles.sessionHeading}>
          <Text style={styles.cardTitle}>Charging session details</Text>
          <Text style={styles.cardSubtitle}>Session CS-{session.id}</Text>
        </View>
        <Text style={[styles.completedBadge, selected && styles.selectedBadge]}>{selected ? 'Selected' : 'Completed'}</Text>
      </View>
      <View style={styles.detailGrid}>
        <View style={styles.detailCell}>
          <Text style={styles.detailLabel}>STATION</Text>
          <Text numberOfLines={1} style={styles.detailValue}>{session.station?.name ?? 'Unknown station'}</Text>
        </View>
        <View style={styles.detailCell}>
          <Text style={styles.detailLabel}>CHARGER ID</Text>
          <Text numberOfLines={1} style={styles.detailValue}>{session.charger?.code ?? 'Unknown charger'}</Text>
        </View>
        <View style={styles.detailCell}>
          <Text style={styles.detailLabel}>ENERGY CONSUMED</Text>
          <Text style={styles.detailValue}>{session.energy_kwh.toFixed(2)} kWh</Text>
        </View>
        <View style={styles.detailCell}>
          <Text style={styles.detailLabel}>DURATION</Text>
          <Text style={styles.detailValue}>{durationLabel(session.started_at, session.ended_at)}</Text>
        </View>
      </View>
      <Text style={styles.sessionDate}>Ended {session.ended_at ? dateLabel(session.ended_at) : 'date unavailable'}</Text>
      <View style={styles.amountSummary}>
        <Text style={styles.summaryHeading}>Order summary</Text>
        <View style={styles.summaryLine}>
          <Text style={styles.amountFormula}>Charging cost · {session.energy_kwh.toFixed(2)} kWh × RM {rate.toFixed(2)} / kWh</Text>
          <Text style={styles.summaryValue}>RM {total.toFixed(2)}</Text>
        </View>
        <View style={styles.summaryLine}>
          <Text style={styles.amountFormula}>Additional fees</Text>
          <Text style={styles.summaryValue}>RM 0.00</Text>
        </View>
        <View style={styles.summaryDivider} />
        <Text style={styles.totalLabel}>TOTAL AMOUNT</Text>
        <Text style={styles.amountTotal}>RM {total.toFixed(2)}</Text>
      </View>
      <Text style={styles.checkoutMethodsNote}>Stripe Checkout will show the payment methods enabled for this account and available for this payment.</Text>
      <Pressable
        accessibilityRole="button"
        disabled={!validAmount || isProcessing}
        onPress={onCheckout}
        style={[styles.checkoutButton, (!validAmount || isProcessing) && styles.checkoutButtonDisabled]}>
        <Text style={styles.checkoutText}>{isProcessing ? 'Opening secure checkout…' : validAmount ? `Continue to payment — RM ${total.toFixed(2)}` : 'Station tariff required'}</Text>
      </Pressable>
      <Text style={styles.secureNote}>Stripe sandbox checkout · Test payments only; no real money is collected.</Text>
    </View>
  );
}

function NoPaymentCard({ session }: { session: ChargingSession }) {
  return (
    <View style={styles.noPaymentCard}>
      <View style={styles.cardHeading}>
        <View style={styles.sessionHeading}>
          <Text style={styles.cardTitle}>{session.station?.name ?? 'Charging station'}</Text>
          <Text style={styles.cardSubtitle}>{session.charger?.code ?? 'Charger'} · Session CS-{session.id}</Text>
        </View>
        <Text style={styles.noPaymentBadge}>No payment due</Text>
      </View>
      <View style={styles.noPaymentAmountRow}>
        <View>
          <Text style={styles.noPaymentKwh}>{session.energy_kwh.toFixed(2)} kWh delivered</Text>
          <Text style={styles.sessionDate}>Ended {session.ended_at ? dateLabel(session.ended_at) : 'date unavailable'}</Text>
        </View>
        <Text style={styles.amountTotal}>RM 0.00</Text>
      </View>
      <Text style={styles.noPaymentText}>No energy was delivered, so there is nothing to pay. This session can end without a checkout.</Text>
    </View>
  );
}

export default function PaymentsScreen() {
  const { sessionId: selectedSessionParam } = useLocalSearchParams<{ sessionId?: string }>();
  const selectedSessionId = Number(selectedSessionParam);
  const model = usePayments();
  async function handleCheckout(session: ChargingSession) {
    await model.recordPayment(session.id);
  }

  const orderedSessions = [...model.unpaidSessions].sort((first, second) =>
    Number(second.id === selectedSessionId) - Number(first.id === selectedSessionId),
  );
  const noPaymentSessions = orderedSessions.filter((session) => session.energy_kwh <= 0);
  const checkoutSessions = orderedSessions.filter((session) => session.energy_kwh > 0);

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
          <Text style={styles.eyebrow}>PAYMENT MODULE</Text>
          <Text style={styles.title}>Process Payment</Text>
          <Text style={styles.subtitle}>Review the charging session and amount before checkout.</Text>
        </View>

        <PaymentNavigation />

        <View style={styles.testNotice}>
          <Text style={styles.testNoticeTitle}>Test mode</Text>
          <Text style={styles.testNoticeText}>Checkout opens Stripe in test mode. Use Stripe test payment details; no real money is collected.</Text>
        </View>

        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        <View style={styles.sectionHeading}>
          <Text style={styles.sectionTitle}>Completed sessions</Text>
          <Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }} style={styles.refreshButton}>
            <Text style={styles.refreshText}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text>
          </Pressable>
        </View>

        {model.isLoading && model.unpaidSessions.length === 0 ? <Text style={styles.helperText}>Loading completed sessions…</Text> : null}
        {!model.isLoading && model.unpaidSessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No sessions ready for checkout</Text>
            <Text style={styles.emptyText}>End a charging session first. Completed sessions with an unpaid balance will appear here.</Text>
          </View>
        ) : null}

        {checkoutSessions.map((session) => (
          <CheckoutCard
            key={session.id}
            session={session}
            selected={session.id === selectedSessionId}
            isProcessing={model.processingSessionId === session.id}
            onCheckout={() => { void handleCheckout(session); }}
          />
        ))}

        {noPaymentSessions.length > 0 ? (
          <>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>No payment due</Text>
            </View>
            {noPaymentSessions.map((session) => <NoPaymentCard key={session.id} session={session} />)}
          </>
        ) : null}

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
  testNotice: { borderRadius: 12, backgroundColor: '#FFF4DE', padding: 13, marginBottom: 18 },
  testNoticeTitle: { color: '#805A10', fontSize: 12, fontWeight: '800' },
  testNoticeText: { color: '#6D5A34', fontSize: 11, lineHeight: 16, marginTop: 4 },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10, marginTop: 3 },
  sectionTitle: { color: ink, fontSize: 16, fontWeight: '700' },
  refreshButton: { padding: 6 },
  refreshText: { color: green, fontSize: 11, fontWeight: '700' },
  helperText: { color: muted, fontSize: 12, lineHeight: 18, textAlign: 'center', padding: 17 },
  emptyCard: { backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E5ECE7', padding: 19, alignItems: 'center', marginBottom: 22 },
  emptyTitle: { color: ink, fontSize: 14, fontWeight: '700' },
  emptyText: { color: muted, fontSize: 11, lineHeight: 17, textAlign: 'center', marginTop: 5 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#E5ECE7', padding: 15, marginBottom: 12 },
  cardHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  sessionHeading: { flex: 1 },
  cardTitle: { color: ink, fontSize: 14, fontWeight: '700' },
  cardSubtitle: { color: muted, fontSize: 11, marginTop: 4 },
  completedBadge: { color: green, backgroundColor: '#EAF7EF', fontSize: 10, fontWeight: '700', paddingVertical: 4, paddingHorizontal: 8, borderRadius: 9, overflow: 'hidden' },
  selectedBadge: { color: '#FFFFFF', backgroundColor: green },
  sessionDate: { color: muted, fontSize: 10, marginTop: 8 },
  amountSummary: { borderRadius: 10, backgroundColor: '#F4F7F4', padding: 12, marginTop: 12 },
  detailGrid: { flexDirection: 'row', flexWrap: 'wrap', backgroundColor: '#F7F9F8', borderRadius: 11, marginTop: 13, padding: 7 },
  detailCell: { width: '50%', paddingHorizontal: 7, paddingVertical: 8 },
  detailLabel: { color: muted, fontSize: 8, fontWeight: '700', letterSpacing: 0.7 },
  detailValue: { color: ink, fontSize: 11, fontWeight: '600', marginTop: 4 },
  summaryHeading: { color: ink, fontSize: 12, fontWeight: '700', marginBottom: 10 },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 },
  summaryValue: { color: ink, fontSize: 10, fontWeight: '600' },
  summaryDivider: { height: 1, backgroundColor: '#DDE7E0', marginVertical: 4 },
  totalLabel: { color: muted, fontSize: 9, fontWeight: '700', letterSpacing: 0.8, marginTop: 4 },
  amountFormula: { color: muted, fontSize: 11 },
  amountTotal: { color: green, fontSize: 21, fontWeight: '800', marginTop: 4 },
  checkoutMethodsNote: { color: muted, fontSize: 10, lineHeight: 15, marginTop: 12 },
  checkoutButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: green, borderRadius: 10, marginTop: 15 },
  checkoutButtonDisabled: { backgroundColor: '#93A69A' },
  checkoutText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  secureNote: { color: muted, fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 9 },
  noPaymentCard: { backgroundColor: '#FFFFFF', borderRadius: 15, borderWidth: 1, borderColor: '#D8EADF', padding: 15, marginBottom: 12 },
  noPaymentBadge: { color: green, backgroundColor: '#EAF7EF', fontSize: 9, fontWeight: '700', paddingVertical: 5, paddingHorizontal: 7, borderRadius: 9, overflow: 'hidden' },
  noPaymentAmountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, padding: 11, borderRadius: 10, backgroundColor: '#F2F8F4' },
  noPaymentKwh: { color: ink, fontSize: 11, fontWeight: '700' },
  noPaymentText: { color: muted, fontSize: 10, lineHeight: 15, marginTop: 10 },
});
