<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Battery;
use App\Models\BatteryControlLog;
use App\Models\BatteryEnergyUsage;
use App\Models\BatteryHealthRecord;
use App\Models\Station;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;

class BatteryStorageController extends Controller
{
    public function index(Station $station): JsonResponse
    {
        Gate::authorize('view', $station);

        return response()->json(['data' => $station->batteries()
            ->with(['latestEnergyUsage', 'latestHealthRecord'])
            ->with(['controlLogs' => fn ($query) => $query->latest('executed_at')->limit(5)])
            ->orderBy('battery_id')->get()]);
    }

    public function store(Request $request, Station $station): JsonResponse
    {
        Gate::authorize('update', $station);
        $data = $request->validate([
            'battery_name' => ['required', 'string', 'max:255'],
            'capacity_kwh' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'state_of_charge' => ['sometimes', 'numeric', 'min:0', 'max:100'],
            'connection_status' => ['sometimes', Rule::in(['online', 'offline', 'faulty'])],
        ]);

        $battery = DB::transaction(function () use ($station, $data): Battery {
            $soc = (float) ($data['state_of_charge'] ?? 0);
            $battery = $station->batteries()->create([
                'battery_name' => $data['battery_name'],
                'capacity_kwh' => $data['capacity_kwh'],
                'state_of_charge' => $soc,
                'operating_mode' => 'idle',
                'temperature' => 25,
                'connection_status' => $data['connection_status'] ?? 'offline',
            ]);
            $battery->energyUsage()->create([
                'charged_energy_kwh' => 0,
                'discharged_energy_kwh' => 0,
                'stored_energy_kwh' => round((float) $data['capacity_kwh'] * $soc / 100, 2),
                'recorded_at' => now(),
            ]);

            return $battery;
        });

        return response()->json(['data' => $battery->load(['latestEnergyUsage', 'latestHealthRecord']), 'message' => 'Battery registered. Add a health record and meter readings to begin monitoring.'], 201);
    }

    public function updateConnection(Request $request, Battery $battery): JsonResponse
    {
        Gate::authorize('update', $battery->station);
        $data = $request->validate(['connection_status' => ['required', Rule::in(['online', 'offline', 'faulty'])]]);
        $battery->update(['connection_status' => $data['connection_status']]);
        return response()->json(['data' => $battery->fresh()->load(['latestEnergyUsage', 'latestHealthRecord']), 'message' => 'Connection status saved as a software record.']);
    }

    public function update(Request $request, Battery $battery): JsonResponse
    {
        Gate::authorize('update', $battery->station);
        $data = $request->validate([
            'battery_name' => ['required', 'string', 'max:255'],
            'capacity_kwh' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'state_of_charge' => ['required', 'numeric', 'min:0', 'max:100'],
            'connection_status' => ['required', Rule::in(['online', 'offline', 'faulty'])],
        ]);

        DB::transaction(function () use ($battery, $data): void {
            $locked = Battery::query()->lockForUpdate()->findOrFail($battery->battery_id);
            $locked->update($data);
            // Keep the current stored-energy snapshot consistent with edited capacity/SOC,
            // while preserving older readings as history.
            $locked->energyUsage()->create([
                'charged_energy_kwh' => 0,
                'discharged_energy_kwh' => 0,
                'stored_energy_kwh' => round((float) $data['capacity_kwh'] * (float) $data['state_of_charge'] / 100, 2),
                'recorded_at' => now(),
            ]);
        });

        return response()->json([
            'data' => $battery->fresh()->load(['latestEnergyUsage', 'latestHealthRecord']),
            'message' => 'Battery details updated. This is a software record; no physical battery was changed.',
        ]);
    }

    public function control(Request $request, Battery $battery): JsonResponse
    {
        Gate::authorize('update', $battery->station);
        $data = $request->validate([
            'new_mode' => ['required', Rule::in(['charging', 'discharging', 'idle'])],
            'power_limit_kw' => ['nullable', 'numeric', 'gt:0', 'max:100000'],
            'remarks' => ['nullable', 'string', 'max:180'],
        ]);

        [$log, $reason] = DB::transaction(function () use ($battery, $data, $request): array {
            $locked = Battery::query()->lockForUpdate()->findOrFail($battery->battery_id);
            $previous = $locked->operating_mode;
            $mode = $data['new_mode'];
            $reason = null;

            if ($mode !== 'idle') {
                $health = $locked->latestHealthRecord()->first();
                if ($locked->connection_status !== 'online') $reason = 'This battery is offline or faulty. Set it online before starting an operation.';
                elseif (! $health) $reason = 'Record battery health before starting a charging or discharging operation.';
                elseif (in_array($health->maintenance_status, ['critical', 'maintenance_due'], true) || (float) $health->state_of_health < 70) $reason = 'This battery needs inspection before it can be operated.';
                elseif ((float) $locked->temperature > 40) $reason = 'Battery temperature is above the 40°C operating limit.';
                elseif ($mode === 'charging' && (float) $locked->state_of_charge >= 95) $reason = 'Charging is blocked at 95% SOC or above.';
                elseif ($mode === 'discharging' && (float) $locked->state_of_charge <= 10) $reason = 'Discharging is blocked at 10% SOC or below.';
                elseif (($data['power_limit_kw'] ?? null) !== null && (float) $data['power_limit_kw'] > (float) $locked->station->max_capacity_kw) $reason = 'The requested power limit exceeds this station’s maximum capacity.';
            }

            $log = $locked->controlLogs()->create([
                'user_id' => $request->user()->user_id,
                'previous_mode' => $previous,
                'new_mode' => $mode,
                'power_limit_kw' => $data['power_limit_kw'] ?? null,
                'command_status' => $reason ? 'rejected' : 'successful',
                'executed_at' => now(),
                'remarks' => $reason ?? (($data['remarks'] ?? null) ?: 'Recorded in EV Charge software; no physical battery hardware was controlled.'),
            ]);
            if (! $reason) $locked->update(['operating_mode' => $mode]);

            return [$log, $reason];
        });

        if ($reason) return response()->json(['message' => $reason, 'data' => $log], 422);
        return response()->json(['data' => $log, 'message' => 'Operation recorded in software. It does not control physical battery hardware.']);
    }

    public function energyIndex(Request $request, Battery $battery): JsonResponse
    {
        Gate::authorize('view', $battery->station);
        $validated = $request->validate(['days' => ['sometimes', Rule::in([7, 30, 90, '7', '30', '90'])]]);
        $days = (int) ($validated['days'] ?? 30);
        return response()->json(['data' => $battery->energyUsage()->where('recorded_at', '>=', now()->subDays($days))->latest('recorded_at')->get()]);
    }

    public function energyStore(Request $request, Battery $battery): JsonResponse
    {
        Gate::authorize('update', $battery->station);
        $data = $request->validate([
            'charged_energy_kwh' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'discharged_energy_kwh' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'stored_energy_kwh' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'recorded_at' => ['sometimes', 'date'],
        ]);
        if ((float) $data['stored_energy_kwh'] > (float) $battery->capacity_kwh) {
            return response()->json(['message' => 'Stored energy cannot exceed this battery’s capacity.'], 422);
        }

        $usage = DB::transaction(function () use ($battery, $data): BatteryEnergyUsage {
            $locked = Battery::query()->lockForUpdate()->findOrFail($battery->battery_id);
            $usage = $locked->energyUsage()->create($data + ['recorded_at' => now()]);
            $locked->update(['state_of_charge' => round((float) $data['stored_energy_kwh'] / (float) $locked->capacity_kwh * 100, 2)]);
            return $usage;
        });

        return response()->json(['data' => $usage, 'message' => 'Energy reading saved.'], 201);
    }

    public function healthIndex(Battery $battery): JsonResponse
    {
        Gate::authorize('view', $battery->station);
        return response()->json(['data' => $battery->healthRecords()->latest('recorded_at')->limit(100)->get()]);
    }

    public function healthStore(Request $request, Battery $battery): JsonResponse
    {
        Gate::authorize('update', $battery->station);
        $data = $request->validate([
            'state_of_health' => ['required', 'numeric', 'min:0', 'max:100'],
            'cycle_count' => ['required', 'integer', 'min:0', 'max:10000000'],
            'temperature' => ['required', 'numeric', 'min:-50', 'max:200'],
            'fault_status' => ['nullable', 'string', 'max:255'],
            'maintenance_status' => ['required', Rule::in(['healthy', 'attention_required', 'maintenance_due', 'critical'])],
        ]);
        $record = DB::transaction(function () use ($battery, $data): BatteryHealthRecord {
            $locked = Battery::query()->lockForUpdate()->findOrFail($battery->battery_id);
            $record = $locked->healthRecords()->create($data + ['recorded_at' => now()]);
            $locked->update(['temperature' => $data['temperature']]);
            return $record;
        });

        return response()->json(['data' => $record, 'message' => 'Health record saved.'], 201);
    }

    public function report(Request $request, Station $station): JsonResponse
    {
        Gate::authorize('view', $station);
        $data = $request->validate([
            'days' => ['sometimes', Rule::in([7, 30, 90, '7', '30', '90'])],
            'battery_id' => ['nullable', 'integer', Rule::exists('battery', 'battery_id')->where('station_id', $station->station_id)],
            'from_date' => ['nullable', 'date'],
            'to_date' => ['nullable', 'date', 'after_or_equal:from_date'],
        ]);
        $days = (int) ($data['days'] ?? 30);
        $batteriesQuery = $station->batteries()->with(['latestEnergyUsage', 'latestHealthRecord']);
        if (! empty($data['battery_id'])) $batteriesQuery->where('battery_id', $data['battery_id']);
        $batteries = $batteriesQuery->get();
        $from = isset($data['from_date']) ? Carbon::parse($data['from_date'])->startOfDay() : now()->subDays($days);
        $to = isset($data['to_date']) ? Carbon::parse($data['to_date'])->endOfDay() : now();
        $usageQuery = BatteryEnergyUsage::query()->whereIn('battery_id', $batteries->pluck('battery_id'))->whereBetween('recorded_at', [$from, $to]);
        $usage = $usageQuery->orderBy('recorded_at')->get();
        $healthTrend = BatteryHealthRecord::query()->whereIn('battery_id', $batteries->pluck('battery_id'))
            ->whereBetween('recorded_at', [$from, $to])->orderBy('recorded_at')->get()
            ->groupBy(fn (BatteryHealthRecord $item) => $item->recorded_at->format('Y-m-d'))
            ->map(fn ($records, string $date) => ['date' => $date, 'average_state_of_health' => round((float) $records->avg('state_of_health'), 2)])->values();
        $trend = $usage->groupBy(fn (BatteryEnergyUsage $item) => $item->recorded_at->format('Y-m-d'))
            ->map(fn ($items, string $date) => [
                'date' => $date,
                'charged_energy_kwh' => round((float) $items->sum('charged_energy_kwh'), 2),
                'discharged_energy_kwh' => round((float) $items->sum('discharged_energy_kwh'), 2),
            ])->values();
        $charged = (float) $usage->sum('charged_energy_kwh');
        $discharged = (float) $usage->sum('discharged_energy_kwh');
        $stored = (float) $batteries->sum(fn (Battery $battery) => (float) ($battery->latestEnergyUsage?->stored_energy_kwh ?? 0));

        return response()->json(['data' => [
            'days' => $days,
            'from_date' => $from->toDateString(),
            'to_date' => $to->toDateString(),
            'battery_count' => $batteries->count(),
            'installed_capacity_kwh' => round((float) $batteries->sum('capacity_kwh'), 2),
            'stored_energy_kwh' => round($stored, 2),
            'charged_energy_kwh' => round($charged, 2),
            'discharged_energy_kwh' => round($discharged, 2),
            'estimated_grid_cost_offset_rm' => round($discharged * (float) ($station->tariff_per_kwh ?? 0), 2),
            'trend' => $trend,
            'health_trend' => $healthTrend,
            'batteries' => $batteries->map(fn (Battery $battery) => [
                'battery_id' => $battery->battery_id,
                'battery_name' => $battery->battery_name,
                'capacity_kwh' => $battery->capacity_kwh,
                'state_of_charge' => $battery->state_of_charge,
                'operating_mode' => $battery->operating_mode,
                'stored_energy_kwh' => $battery->latestEnergyUsage?->stored_energy_kwh ?? 0,
            ])->values(),
        ]]);
    }
}
