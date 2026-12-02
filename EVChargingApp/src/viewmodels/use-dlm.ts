import { useCallback, useEffect, useState } from 'react';
import { getChargers, updateChargerPriority, type Charger, type ChargerPriority } from '@/services/chargers';
import { getStations, updateStationPowerLimit, type Station } from '@/services/stations';
import {
  acknowledgeLoadAlert,
  dismissLoadAlert,
  getEnergyReport,
  getLoadAlerts,
  getStationPowerData,
  recordPowerReading,
  type EnergyReport,
  type LoadAlertRecord,
  type StationPowerData,
} from '@/services/dlm';

export type DlmCharger = Charger & { station_name: string };

type DlmNetwork = { stations: Station[]; chargers: DlmCharger[] };

async function fetchNetwork(): Promise<DlmNetwork> {
  const stations = await getStations();
  const grouped = await Promise.all(stations.map(async (station) => ({
    station,
    chargers: await getChargers(station.id),
  })));
  return {
    stations,
    chargers: grouped.flatMap(({ station, chargers }) =>
      chargers.map((charger) => ({ ...charger, station_name: station.name })),
    ),
  };
}

export function useDlm() {
  const [stations, setStations] = useState<Station[]>([]);
  const [chargers, setChargers] = useState<DlmCharger[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingChargerId, setSavingChargerId] = useState<number | null>(null);
  const [savingReadingChargerId, setSavingReadingChargerId] = useState<number | null>(null);
  const [savingAlertId, setSavingAlertId] = useState<number | null>(null);
  const [isLoadingTelemetry, setIsLoadingTelemetry] = useState(false);
  const [powerData, setPowerData] = useState<StationPowerData | null>(null);
  const [alerts, setAlerts] = useState<LoadAlertRecord[]>([]);
  const [energyReport, setEnergyReport] = useState<EnergyReport | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const network = await fetchNetwork();
    setStations(network.stations);
    setChargers(network.chargers);
  }, []);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load load-management data.');
    } finally {
      setIsLoading(false);
    }
  }, [load]);

  useEffect(() => {
    let active = true;
    fetchNetwork()
      .then((network) => {
        if (active) {
          setStations(network.stations);
          setChargers(network.chargers);
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load load-management data.');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [load]);

  const changePriority = useCallback(async (chargerId: number, priority: ChargerPriority) => {
    setSavingChargerId(chargerId);
    setError('');
    try {
      const updated = await updateChargerPriority(chargerId, priority);
      setChargers((current) => current.map((charger) => charger.id === chargerId
        ? { ...charger, priority: updated.priority }
        : charger));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save the charger priority.');
    } finally {
      setSavingChargerId(null);
    }
  }, []);

  const savePowerLimit = useCallback(async (stationId: number, limitKw: number | null) => {
    const updated = await updateStationPowerLimit(stationId, limitKw);
    setStations((current) => current.map((station) => station.id === stationId ? updated : station));
  }, []);

  const refreshStationLive = useCallback(async (stationId: number) => {
    try {
      const [loadedPowerData, loadedAlerts] = await Promise.all([
        getStationPowerData(stationId),
        getLoadAlerts(stationId),
      ]);
      setPowerData(loadedPowerData);
      setAlerts(loadedAlerts);
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not refresh station power data.');
    }
  }, []);

  const loadStationData = useCallback(async (stationId: number, days: number) => {
    setIsLoadingTelemetry(true);
    try {
      const [loadedPowerData, loadedAlerts, loadedReport] = await Promise.all([
        getStationPowerData(stationId),
        getLoadAlerts(stationId),
        getEnergyReport(stationId, days),
      ]);
      setPowerData(loadedPowerData);
      setAlerts(loadedAlerts);
      setEnergyReport(loadedReport);
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load station power data and reports.');
    } finally {
      setIsLoadingTelemetry(false);
    }
  }, []);

  const recordReading = useCallback(async (chargerId: number, powerKw: number, energyKwh: number) => {
    setSavingReadingChargerId(chargerId);
    setError('');
    try {
      await recordPowerReading(chargerId, powerKw, energyKwh);
    } catch (requestError) {
      throw requestError;
    } finally {
      setSavingReadingChargerId(null);
    }
  }, []);

  const acknowledgeAlert = useCallback(async (alertId: number) => {
    setSavingAlertId(alertId);
    setError('');
    try {
      const updated = await acknowledgeLoadAlert(alertId);
      setAlerts((current) => current.map((alert) => alert.alert_id === alertId ? updated : alert));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not acknowledge the load alert.');
    } finally {
      setSavingAlertId(null);
    }
  }, []);

  const dismissAlert = useCallback(async (alertId: number) => {
    setSavingAlertId(alertId);
    setError('');
    try {
      const updated = await dismissLoadAlert(alertId);
      setAlerts((current) => current.map((alert) => alert.alert_id === alertId ? updated : alert));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not dismiss the load alert.');
    } finally {
      setSavingAlertId(null);
    }
  }, []);

  return {
    stations,
    chargers,
    isLoading,
    savingChargerId,
    savingReadingChargerId,
    savingAlertId,
    isLoadingTelemetry,
    powerData,
    alerts,
    energyReport,
    error,
    refresh,
    changePriority,
    savePowerLimit,
    refreshStationLive,
    loadStationData,
    recordReading,
    acknowledgeAlert,
    dismissAlert,
  };
}
