import { useCallback, useEffect, useState } from 'react';
import { getChargingSessions, type ChargingSession } from '@/services/charging-sessions';

export type SessionFilter = 'all' | 'active' | 'completed';

export function useChargingSessions() {
  const [filter, setFilter] = useState<SessionFilter>('all');
  const [sessions, setSessions] = useState<ChargingSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async (selectedFilter = filter) => {
    setIsLoading(true);
    setError('');
    try {
      setSessions(await getChargingSessions(selectedFilter === 'all' ? null : selectedFilter));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load charging sessions.');
    } finally {
      setIsLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    let isActive = true;

    getChargingSessions(filter === 'all' ? null : filter)
      .then((data) => {
        if (isActive) setSessions(data);
      })
      .catch((requestError: unknown) => {
        if (isActive) {
          setError(requestError instanceof Error ? requestError.message : 'Could not load charging sessions.');
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false);
      });

    return () => {
      isActive = false;
    };
  }, [filter]);

  function selectFilter(nextFilter: SessionFilter) {
    if (nextFilter === filter) {
      void refresh(nextFilter);
      return;
    }
    setIsLoading(true);
    setError('');
    setFilter(nextFilter);
  }

  return { filter, selectFilter, sessions, isLoading, error, refresh: () => refresh() };
}
