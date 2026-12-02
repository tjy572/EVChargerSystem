import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PaymentNavigation } from '@/components/payment-navigation';
import { completeRefund, createRefundRequest, type RefundReason, type RefundRecord } from '@/services/charging-sessions';
import { usePaymentRecords } from '@/viewmodels/use-payment-records';

const green = '#168451';
const ink = '#17231D';
const muted = '#718078';
const reasons: { value: RefundReason; label: string }[] = [
  { value: 'duplicate', label: 'Duplicate payment' },
  { value: 'session_issue', label: 'Charging session issue' },
  { value: 'overcharged', label: 'Incorrect amount' },
  { value: 'other', label: 'Other reason' },
];

function refundStatusLabel(status: RefundRecord['status']): string {
  if (status === 'pending') return 'Pending';
  if (status === 'processing') return 'Processing';
  if (status === 'failed') return 'Failed';
  if (status === 'legacy_test') return 'Old test refund record';
  return 'Processed in test mode';
}

export default function RefundsScreen() {
  const { paymentId: paymentIdParam } = useLocalSearchParams<{ paymentId?: string }>();
  const model = usePaymentRecords();
  const initialId = Number(paymentIdParam);
  const [selectedPaymentId, setSelectedPaymentId] = useState(Number.isFinite(initialId) && initialId > 0 ? initialId : null);
  const [amountByPayment, setAmountByPayment] = useState<Record<number, string>>({});
  const [reason, setReason] = useState<RefundReason>('other');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const payment = model.payments.find((item) => item.id === selectedPaymentId);
  const refundAmount = payment ? amountByPayment[payment.id] ?? payment.amount.toFixed(2) : '';
  const availablePayments = model.payments.filter((item) =>
    item.status === 'paid' && !model.refunds.some((refund) => refund.payment_id === item.id),
  );

  async function submitRequest() {
    if (!payment) {
      setError('Select a payment first.');
      return;
    }
    const amountValue = Number(refundAmount);
    if (!Number.isFinite(amountValue) || amountValue <= 0 || amountValue > payment.amount) {
      setError(`Enter an amount greater than RM 0.00 and no more than RM ${payment.amount.toFixed(2)}.`);
      return;
    }

    setBusy(true);
    setError('');
    try {
      await createRefundRequest(payment.id, amountValue, reason, remarks.trim());
      setRemarks('');
      await model.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not submit this refund request.');
    } finally {
      setBusy(false);
    }
  }

  async function markTestRefundProcessed(refund: RefundRecord) {
    setBusy(true);
    setError('');
    try {
      await completeRefund(refund.id);
      await model.refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update this test refund.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" onPress={() => router.replace('/payment-transactions')} style={styles.backButton}><Text style={styles.backText}>‹  Transactions</Text></Pressable>
          <Text style={styles.brand}>EV CHARGE</Text>
        </View>
        <View style={styles.titleBlock}>
          <Text style={styles.eyebrow}>OPEN PAYMENT</Text>
          <Text style={styles.title}>Refund payment</Text>
          <Text style={styles.subtitle}>Submit and track a refund for a completed Stripe test-mode payment.</Text>
        </View>
        <PaymentNavigation />
        <View style={styles.testNotice}>
          <Text style={styles.testTitle}>Stripe test mode</Text>
          <Text style={styles.testText}>Refunds are sent to Stripe’s sandbox. No real money is returned.</Text>
        </View>
        {model.error ? <Text accessibilityRole="alert" style={styles.error}>{model.error}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

        <Text style={styles.sectionTitle}>Choose a payment</Text>
        {availablePayments.length === 0 ? (
          <Text style={styles.helperText}>There are no paid payments without a refund request. Existing refund requests are listed below.</Text>
        ) : availablePayments.map((item) => {
          const selected = selectedPaymentId === item.id;
          return (
            <View key={item.id} style={[styles.paymentOption, selected && styles.paymentOptionSelected]}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSelectedPaymentId(selected ? null : item.id)} style={styles.paymentOptionHeader}>
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>{item.session?.station_name ?? 'Charging station'}</Text>
                  <Text style={styles.optionDetail}>{item.reference} · {item.session?.charger_code ?? 'Charger'}</Text>
                </View>
                <View style={styles.optionAmountBlock}>
                  <Text style={styles.optionAmount}>RM {item.amount.toFixed(2)}</Text>
                </View>
              </Pressable>

              {selected ? (
                <View style={styles.inlineDetails}>
                  <Text style={styles.inlineHeading}>Refund details</Text>
                  <Text style={styles.fieldLabel}>Refund amount (RM) · original RM {item.amount.toFixed(2)}</Text>
                  <TextInput
                    accessibilityLabel="Refund amount in ringgit"
                    keyboardType="decimal-pad"
                    onChangeText={(value) => setAmountByPayment((current) => ({ ...current, [item.id]: value.replace(/[^0-9.]/g, '') }))}
                    style={styles.input}
                    value={refundAmount}
                  />
                  <Text style={styles.fieldLabel}>Refund reason</Text>
                  <View style={styles.reasonGrid}>
                    {reasons.map((entry) => {
                      const reasonSelected = reason === entry.value;
                      return <Pressable key={entry.value} accessibilityRole="button" accessibilityState={{ selected: reasonSelected }} onPress={() => setReason(entry.value)} style={[styles.reasonChip, reasonSelected && styles.reasonChipSelected]}><Text style={[styles.reasonText, reasonSelected && styles.reasonTextSelected]}>{entry.label}</Text></Pressable>;
                    })}
                  </View>
                  <Text style={styles.fieldLabel}>Remarks (optional)</Text>
                  <TextInput accessibilityLabel="Refund remarks" multiline onChangeText={setRemarks} placeholder="Add details to help explain this request" placeholderTextColor="#9AA69F" style={[styles.input, styles.remarksInput]} textAlignVertical="top" value={remarks} />
                  <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void submitRequest(); }} style={[styles.submitButton, busy && styles.buttonDisabled]}>
                    <Text style={styles.submitText}>{busy ? 'Submitting…' : 'Submit refund request'}</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}

        <View style={styles.listHeading}><Text style={styles.sectionTitle}>Previous refund requests</Text><Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }}><Text style={styles.refresh}>{model.isLoading ? 'Loading…' : 'Refresh'}</Text></Pressable></View>
        {model.refunds.length === 0 ? <Text style={styles.helperText}>Refund request records will appear here.</Text> : model.refunds.map((refund) => {
          const selected = selectedPaymentId === refund.payment_id;
          return (
            <View key={refund.id} style={[styles.historyCard, selected && styles.paymentOptionSelected]}>
              <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setSelectedPaymentId(selected ? null : refund.payment_id)} style={styles.historyHeader}>
                <View style={styles.optionCopy}>
                  <Text style={styles.optionTitle}>{refund.payment?.station_name ?? 'Charging station'}</Text>
                  <Text style={styles.optionDetail}>{refund.payment?.reference ?? `Payment ${refund.payment_id}`} · {refundStatusLabel(refund.status)}</Text>
                </View>
                <Text style={styles.optionAmount}>RM {refund.amount.toFixed(2)}</Text>
              </Pressable>
              {selected ? (
                <View style={styles.inlineDetails}>
                  <Text style={styles.inlineHeading}>Refund request details</Text>
                  <View style={styles.statusLine}>
                    <Text style={styles.statusBadge}>{refundStatusLabel(refund.status)}</Text>
                    <Text style={styles.refundAmount}>RM {refund.amount.toFixed(2)}</Text>
                  </View>
                  <Text style={styles.detail}>Reason: {reasons.find((entry) => entry.value === refund.reason)?.label ?? refund.reason}</Text>
                  {refund.remarks ? <Text style={styles.detail}>Remarks: {refund.remarks}</Text> : null}
                  {refund.status === 'pending' ? (
                    <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void markTestRefundProcessed(refund); }} style={[styles.submitButton, busy && styles.buttonDisabled]}>
                      <Text style={styles.submitText}>{busy ? 'Processing…' : 'Process Refund'}</Text>
                    </Pressable>
                  ) : refund.status === 'processing' ? (
                    <>
                      <Text style={styles.processedNote}>Stripe has received this refund. Check its latest status below.</Text>
                      <Pressable accessibilityRole="button" disabled={model.isLoading} onPress={() => { void model.refresh(); }} style={styles.statusCheckButton}>
                        <Text style={styles.statusCheckText}>{model.isLoading ? 'Checking…' : 'Check Refund Status'}</Text>
                      </Pressable>
                    </>
                  ) : <Text style={styles.processedNote}>{refund.status === 'failed'
                    ? 'Stripe reported that this refund failed. Check the refund in your Stripe sandbox dashboard.'
                    : refund.status === 'legacy_test'
                      ? 'This old test refund was not sent to Stripe, so it does not count as a processed refund.'
                      : 'Stripe has processed this test-mode refund.'}</Text>}
                </View>
              ) : null}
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
  titleBlock: { marginTop: 25, marginBottom: 12 },
  eyebrow: { color: green, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  title: { color: ink, fontSize: 26, fontWeight: '800', marginTop: 7 },
  subtitle: { color: muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  testNotice: { borderRadius: 12, backgroundColor: '#FFF4DE', padding: 12, marginVertical: 13 },
  testTitle: { color: '#805A10', fontSize: 11, fontWeight: '800' },
  testText: { color: '#6D5A34', fontSize: 10, lineHeight: 15, marginTop: 4 },
  error: { color: '#C62828', backgroundColor: '#FFF1F0', borderRadius: 10, padding: 12, fontSize: 11, lineHeight: 16, marginBottom: 12 },
  sectionTitle: { color: ink, fontSize: 14, fontWeight: '700', marginBottom: 9 },
  paymentOption: { borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', marginBottom: 8, overflow: 'hidden' },
  paymentOptionSelected: { borderColor: green, backgroundColor: '#F2FAF5' },
  paymentOptionHeader: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 12 },
  optionCopy: { flex: 1 },
  optionAmountBlock: { alignItems: 'flex-end', gap: 3 },
  optionTitle: { color: ink, fontSize: 11, fontWeight: '700' },
  optionDetail: { color: muted, fontSize: 9, marginTop: 4 },
  optionAmount: { color: green, fontSize: 12, fontWeight: '800' },
  inlineDetails: { borderTopWidth: 1, borderTopColor: '#E5ECE7', paddingHorizontal: 12, paddingTop: 11, paddingBottom: 13, backgroundColor: '#FFFFFF' },
  inlineHeading: { color: ink, fontSize: 12, fontWeight: '700', marginBottom: 8 },
  fieldLabel: { color: ink, fontSize: 10, fontWeight: '700', marginTop: 9, marginBottom: 6 },
  input: { minHeight: 41, borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, paddingHorizontal: 10, color: ink, fontSize: 11 },
  remarksInput: { height: 72, paddingTop: 9 },
  reasonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  reasonChip: { borderWidth: 1, borderColor: '#D7E4DB', borderRadius: 9, paddingVertical: 8, paddingHorizontal: 9 },
  reasonChipSelected: { borderColor: green, backgroundColor: '#EAF7EF' },
  reasonText: { color: muted, fontSize: 9, fontWeight: '600' },
  reasonTextSelected: { color: green, fontWeight: '800' },
  submitButton: { minHeight: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: green, paddingHorizontal: 13, marginTop: 15 },
  buttonDisabled: { opacity: 0.65 },
  submitText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  statusCheckButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 9, borderWidth: 1, borderColor: green, paddingHorizontal: 12, marginTop: 11 },
  statusCheckText: { color: green, fontSize: 10, fontWeight: '700' },
  statusLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  statusBadge: { overflow: 'hidden', borderRadius: 8, paddingVertical: 5, paddingHorizontal: 8, color: '#805A10', backgroundColor: '#FFF4DE', fontSize: 9, fontWeight: '700' },
  refundAmount: { color: green, fontSize: 16, fontWeight: '800' },
  detail: { color: muted, fontSize: 10, lineHeight: 15, marginTop: 8 },
  processedNote: { color: green, fontSize: 10, fontWeight: '700', marginTop: 12 },
  listHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 8 },
  refresh: { color: green, fontSize: 10, fontWeight: '700' },
  historyCard: { borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5ECE7', marginBottom: 8, overflow: 'hidden' },
  historyHeader: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 12 },
  helperText: { color: muted, fontSize: 10, lineHeight: 15, textAlign: 'center', padding: 14 },
});
