import { useCallback, useEffect, useState } from 'react';
import {
  createStation,
  deleteStation,
  getStations,
  Station,
  StationInput,
  StationStatus,
  updateStation,
} from '@/services/stations';

type StationForm = {
  name: string;
  location: string;
  address: string;
  maxCapacityKw: string;
  stationType: string;
  chargerCount: string;
  tariffPerKwh: string;
  status: StationStatus;
};

const emptyForm: StationForm = {
  name: '',
  location: '',
  address: '',
  maxCapacityKw: '',
  stationType: 'General',
  chargerCount: '1',
  tariffPerKwh: '1.30',
  status: 'active',
};

export function useStations() {
  const [stations, setStations] = useState<Station[]>([]);
  const [form, setForm] = useState<StationForm>(emptyForm);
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
      setStations(await getStations());
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to load stations.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;

    getStations()
      .then((loadedStations) => {
        if (isActive) {
          setStations(loadedStations);
        }
      })
      .catch((requestError: unknown) => {
        if (isActive) {
          setError(requestError instanceof Error ? requestError.message : 'Unable to load stations.');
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
  }, []);

  const setFormField = useCallback(<Key extends keyof StationForm>(key: Key, value: StationForm[Key]) => {
    setForm((current) => ({ ...current, [key]: value }));
  }, []);

  const startCreate = useCallback(() => {
    setForm(emptyForm);
    setEditingId(null);
    setFormVisible(true);
    setError('');
  }, []);

  const startEdit = useCallback((station: Station) => {
    setForm({
      name: station.name,
      location: station.location,
      address: station.address,
      maxCapacityKw: String(station.max_capacity_kw),
      stationType: station.station_type,
      chargerCount: String(station.charger_count),
      tariffPerKwh: station.tariff_per_kwh.toFixed(2),
      status: station.status,
    });
    setEditingId(station.id);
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
    const chargerCount = Number(form.chargerCount);
    const maxCapacityKw = Number(form.maxCapacityKw);
    const tariffPerKwh = Number(form.tariffPerKwh);
    if (!form.name.trim() || !form.location.trim() || !form.address.trim() || !form.stationType.trim() || !Number.isFinite(maxCapacityKw) || maxCapacityKw <= 0 || maxCapacityKw > 100000 || !Number.isInteger(chargerCount) || chargerCount < 1 || chargerCount > 500) {
      setError('Enter the station name, location, full address, type, maximum capacity, and a charger count from 1 to 500.');
      return;
    }
    if (!Number.isFinite(tariffPerKwh) || tariffPerKwh < 0 || tariffPerKwh > 1000) {
      setError('Enter a station price per kWh from RM 0 to RM 1,000.');
      return;
    }

    const input: StationInput = {
      name: form.name.trim(),
      location: form.location.trim(),
      address: form.address.trim(),
      max_capacity_kw: maxCapacityKw,
      station_type: form.stationType.trim(),
      charger_count: chargerCount,
      tariff_per_kwh: tariffPerKwh,
      status: form.status,
    };

    setIsSaving(true);
    setError('');
    try {
      if (editingId === null) {
        await createStation(input);
      } else {
        await updateStation(editingId, input);
      }
      setFormVisible(false);
      setEditingId(null);
      setForm(emptyForm);
      await refresh();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to save this station.');
    } finally {
      setIsSaving(false);
    }
  }, [editingId, form, refresh]);

  const confirmDelete = useCallback(async (id: number) => {
    setDeletingId(id);
    setError('');
    try {
      await deleteStation(id);
      setStations((current) => current.filter((station) => station.id !== id));
      setConfirmingDeleteId(null);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to delete this station.');
    } finally {
      setDeletingId(null);
    }
  }, []);

  return {
    stations,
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
