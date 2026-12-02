import { useCallback, useEffect, useState } from 'react';
import { getPayments, getRefunds, refreshRefundStatus, type PaymentRecord, type RefundRecord } from '@/services/charging-sessions';

export function usePaymentRecords() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [loadedAt, setLoadedAt] = useState(0);

  const load = useCallback(async () => {
    const [loadedPayments, loadedRefunds] = await Promise.all([getPayments(), getRefunds()]);
    setPayments(loadedPayments);
    setRefunds(loadedRefunds);
    setLoadedAt(Date.now());
  }, []);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const currentRefunds = await getRefunds();
      await Promise.all(currentRefunds.filter((refund) => refund.status === 'processing').map((refund) => refreshRefundStatus(refund.id)));
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load payment data.');
    } finally {
      setIsLoading(false);
    }
  }, [load]);

  useEffect(() => {
    let active = true;
    Promise.all([getPayments(), getRefunds()])
      .then(([loadedPayments, loadedRefunds]) => {
        if (active) {
          setPayments(loadedPayments);
          setRefunds(loadedRefunds);
          setLoadedAt(Date.now());
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load payment data.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  return { payments, refunds, isLoading, error, loadedAt, refresh };
}
