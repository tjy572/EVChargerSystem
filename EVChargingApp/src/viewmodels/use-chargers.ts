import { useCallback, useEffect, useState } from 'react';
import {
  Charger,
  createCharger,
  deleteCharger,
  getChargers,
  updateCharger,
} from '@/services/chargers';
import type { ChargerInput, ChargerStatus, ConnectorType } from '@/services/chargers';
import { getStation, type Station } from '@/services/stations';

type ChargerForm = {
  code: string;
  connectorType: ConnectorType;
  maxPowerKw: string;
  status: ChargerStatus;
};

const emptyForm: ChargerForm = {
  code: '',
  connectorType: 'CCS2',
  maxPowerKw: '50',
  status: 'available',
};

export function useChargers(stationId: number) {
  const [station, setStation] = useState<Station | null>(null);
  const [chargers, setChargers] = useState<Charger[]>([]);
  const [form, setForm] = useState<ChargerForm>(emptyForm);
  const [formVisible, setFormVisible] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [loadedStation, loadedChargers] = await Promise.all([getStation(stationId), getChargers(stationId)]);
      setStation(loadedStation);
      setChargers(loadedChargers);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load chargers.');
    } finally {
      setIsLoading(false);
    }
  }, [stationId]);

  useEffect(() => {
    let isActive = true;

    Promise.all([getStation(stationId), getChargers(stationId)])
      .then(([loadedStation, loadedChargers]) => {
        if (isActive) {
          setStation(loadedStation);
          setChargers(loadedChargers);
        }
      })
      .catch((requestError: unknown) => {
        if (isActive) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load chargers.');
        }
      })
      .finally(() => {
        if (isActive) {
          setIsLoading(false);
        }
      });

    return () => {
      isActive = false;
    };
  }, [stationId]);

  const setFormField = useCallback(<Key extends keyof ChargerForm>(key: Key, value: ChargerForm[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const startCreate = useCallback(() => {
    if (station && chargers.length >= station.charger_count) {
      setError('This station is at its planned capacity. Increase its planned capacity before adding a charger.');
      return;
    }

    setForm(emptyForm);
    setEditingId(null);
    setFormVisible(true);
    setError('');
  }, [chargers.length, station]);

  const startEdit = useCallback((charger: Charger) => {
    setForm({
      code: charger.code,
      connectorType: charger.connector_type,
      maxPowerKw: String(charger.max_power_kw),
      status: charger.status,
    });
    setEditingId(charger.id);
    setFormVisible(true);
    setError('');
  }, []);

  const cancelForm = useCallback(() => {
    setFormVisible(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  }, []);

  const askToDelete = useCallback((id: number) => {
    setConfirmingDeleteId((current) => current === id ? null : id);
    setError('');
  }, []);

  const saveForm = useCallback(async () => {
    if (editingId === null && station && chargers.length >= station.charger_count) {
      setError('This station is at its planned capacity. Increase its planned capacity before adding a charger.');
      return;
    }

    const maxPowerKw = Number(form.maxPowerKw);
    if (!form.code.trim() || !Number.isFinite(maxPowerKw) || maxPowerKw <= 0 || maxPowerKw > 500) {
      setError('Enter a charger code and a power rating greater than 0 and no more than 500 kW.');
      return;
    }

    const input: ChargerInput = {
      code: form.code.trim(),
      connector_type: form.connectorType,
      max_power_kw: maxPowerKw,
      status: form.status,
    };

    setIsSaving(true);
    setError('');
    try {
      if (editingId === null) {
        await createCharger(stationId, input);
      } else {
        await updateCharger(editingId, input);
      }
      setFormVisible(false);
      setEditingId(null);
      setForm(emptyForm);
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save this charger.');
    } finally {
      setIsSaving(false);
    }
  }, [chargers.length, editingId, form, refresh, station, stationId]);

  const confirmDelete = useCallback(async (id: number) => {
    setDeletingId(id);
    setError('');
    try {
      await deleteCharger(id);
      setChargers((current) => current.filter((charger) => charger.id !== id));
      setConfirmingDeleteId(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete this charger.');
    } finally {
      setDeletingId(null);
    }
  }, []);

  return {
    station,
    isAtCapacity: station !== null && chargers.length >= station.charger_count,
    chargers,
    form,
    formVisible,
    editingId,
    deletingId,
    confirmingDeleteId,
    isLoading,
    isSaving,
    error,
    setFormField,
    startCreate,
    startEdit,
    cancelForm,
    askToDelete,
    saveForm,
    confirmDelete,
    refresh,
  };
}
