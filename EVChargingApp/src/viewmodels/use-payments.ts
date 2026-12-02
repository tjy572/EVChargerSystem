import { useCallback, useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { openAuthSessionAsync } from 'expo-web-browser';
import {
  createPaymentRecord,
  getChargingSessions,
  getPayments,
  refreshPaymentStatus,
  type ChargingSession,
  type PaymentRecord,
} from '@/services/charging-sessions';

export function usePayments() {
  const [sessions, setSessions] = useState<ChargingSession[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [processingSessionId, setProcessingSessionId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    const [loadedSessions, loadedPayments] = await Promise.all([
      getChargingSessions('completed'),
      getPayments(),
    ]);
    setSessions(loadedSessions);
    setPayments(loadedPayments);
  }, []);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      await loadData();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load payment data.');
    } finally {
      setIsLoading(false);
    }
  }, [loadData]);

  useEffect(() => {
    let isActive = true;

    Promise.all([getChargingSessions('completed'), getPayments()])
      .then(([loadedSessions, loadedPayments]) => {
        if (isActive) {
          setSessions(loadedSessions);
          setPayments(loadedPayments);
        }
      })
      .catch((requestError: unknown) => {
        if (isActive) {
          setError(requestError instanceof Error ? requestError.message : 'Could not load payment data.');
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, []);

  const recordPayment = useCallback(async (
    sessionId: number,
  ) => {
    setProcessingSessionId(sessionId);
    setError('');
    try {
      const returnUrl = Linking.createURL('payments');
      const checkout = await createPaymentRecord(sessionId, returnUrl);
      await openAuthSessionAsync(checkout.checkoutUrl, returnUrl);
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const payment = await refreshPaymentStatus(checkout.payment.id);
        if (payment.status !== 'pending') break;
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      await loadData();
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not complete checkout.');
      return false;
    } finally {
      setProcessingSessionId(null);
    }
  }, [loadData]);

  const unpaidSessions = sessions.filter((session) => !session.has_payment);

  return { unpaidSessions, payments, isLoading, processingSessionId, error, refresh, recordPayment };
}
