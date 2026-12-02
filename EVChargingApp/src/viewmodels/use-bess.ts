import { useCallback, useEffect, useState } from 'react';
import { getBatteries, type Battery } from '@/services/bess';
import { getStations, type Station } from '@/services/stations';

export function useBess() {
  const [stations, setStations] = useState<Station[]>([]);
  const [batteries, setBatteries] = useState<Battery[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setIsLoading(true); setError('');
    try {
      const loadedStations = await getStations();
      const groups = await Promise.all(loadedStations.map(async (station) => ({ stationId: station.id, data: await getBatteries(station.id) })));
      setStations(loadedStations);
      setBatteries(groups.flatMap(({ stationId, data }) => data.map((battery) => ({ ...battery, station_id: battery.station_id ?? stationId }))));
    } catch (failure) { setError(failure instanceof Error ? failure.message : 'Could not load battery data.'); }
    finally { if (!quiet) setIsLoading(false); }
  }, []);
  useEffect(() => {
    let active = true;
    getStations().then(async (loadedStations) => {
      const groups = await Promise.all(loadedStations.map(async (station) => ({ stationId: station.id, data: await getBatteries(station.id) })));
      if (active) {
        setStations(loadedStations);
        setBatteries(groups.flatMap(({ stationId, data }) => data.map((battery) => ({ ...battery, station_id: battery.station_id ?? stationId }))));
      }
    }).catch((failure: unknown) => { if (active) setError(failure instanceof Error ? failure.message : 'Could not load battery data.'); })
      .finally(() => { if (active) setIsLoading(false); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const timer = setInterval(() => { void refresh(true); }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  return { stations, batteries, isLoading, error, refresh, setBatteries };
}
