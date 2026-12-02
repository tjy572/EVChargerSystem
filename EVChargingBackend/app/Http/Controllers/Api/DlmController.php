<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Charger;
use App\Models\LoadAlert;
use App\Models\PowerUsage;
use App\Models\Station;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class DlmController extends Controller
{
    public function powerUsage(Request $request, Station $station): JsonResponse
    {
        Gate::authorize('view', $station);

        $chargers = $station->chargers()->with('latestPowerUsage')->get();
        $latestReadings = $chargers->map(fn (Charger $charger) => $charger->latestPowerUsage)->filter();
        $chargerIds = $chargers->pluck('charger_id');
        $readings = PowerUsage::query()
            ->whereIn('charger_id', $chargerIds)
            ->with('charger:charger_id,charger_name')
            ->latest('recorded_at')
            ->limit(100)
            ->get()
            ->map(fn (PowerUsage $usage): array => [
                'power_usage_id' => $usage->power_usage_id,
                'charger_id' => $usage->charger_id,
                'charger_code' => $usage->charger?->code,
                'power_kw' => $usage->power_kw,
                'energy_kwh' => $usage->energy_kwh,
                'recorded_at' => $usage->recorded_at,
            ]);

        return response()->json([
            'data' => $readings,
            'current_load_kw' => round((float) $latestReadings->sum('power_kw'), 2),
            'site_power_limit_kw' => $station->site_power_limit_kw,
            'available_capacity_kw' => $station->site_power_limit_kw === null
                ? null
                : round(max(0, $station->site_power_limit_kw - (float) $latestReadings->sum('power_kw')), 2),
            'last_recorded_at' => $latestReadings->max('recorded_at'),
        ]);
    }

    public function storePowerUsage(Request $request, Charger $charger): JsonResponse
    {
        Gate::authorize('update', $charger->station);

        $validated = $request->validate([
            'power_kw' => ['required', 'numeric', 'min:0', 'max:100000'],
            'energy_kwh' => ['required', 'numeric', 'min:0', 'max:100000000'],
            'recorded_at' => ['sometimes', 'date'],
        ]);

        $usage = DB::transaction(function () use ($charger, $validated): PowerUsage {
            $station = Station::query()->lockForUpdate()->findOrFail($charger->station_id);
            $usage = $charger->powerUsage()->create([
                'power_kw' => $validated['power_kw'],
                'energy_kwh' => $validated['energy_kwh'],
                'recorded_at' => $validated['recorded_at'] ?? now(),
            ]);

            $chargers = $station->chargers()->with('latestPowerUsage')->get();
            $currentLoad = round((float) $chargers->map(fn (Charger $item) => $item->latestPowerUsage)->filter()->sum('power_kw'), 2);
            $limit = $station->site_power_limit_kw;
            if ($limit !== null) {
                $level = $currentLoad >= $limit ? 'critical' : ($currentLoad >= $limit * 0.8 ? 'warning' : null);
                if ($level === null) {
                    $station->loadAlerts()->whereIn('alert_status', ['active', 'acknowledged'])->update(['alert_status' => 'resolved']);
                } else {
                    if ($level === 'critical') {
                        $station->loadAlerts()->where('alert_level', 'warning')->whereIn('alert_status', ['active', 'acknowledged'])->update(['alert_status' => 'resolved']);
                    }
                    $alreadyOpen = $station->loadAlerts()
                        ->where('alert_level', $level)
                        ->whereIn('alert_status', ['active', 'acknowledged'])
                        ->exists();

                    if (! $alreadyOpen) {
                        $station->loadAlerts()->create([
                            'current_load_kw' => $currentLoad,
                            'capacity_limit_kw' => number_format($limit, 2, '.', ''),
                            'alert_level' => $level,
                            'alert_status' => 'active',
                            'detected_at' => now(),
                        ]);
                    }
                }
            }

            return $usage;
        });

        $latestReadings = $charger->station->chargers()->with('latestPowerUsage')->get()->map(fn (Charger $item) => $item->latestPowerUsage)->filter();
        $currentLoad = round((float) $latestReadings->sum('power_kw'), 2);
        $activeAlert = $charger->station->loadAlerts()->where('alert_status', 'active')->latest('detected_at')->first();

        return response()->json([
            'data' => [
                'power_usage_id' => $usage->power_usage_id,
                'charger_id' => $usage->charger_id,
                'power_kw' => $usage->power_kw,
                'energy_kwh' => $usage->energy_kwh,
                'recorded_at' => $usage->recorded_at,
            ],
            'current_load_kw' => $currentLoad,
            'alert' => $activeAlert,
        ], 201);
    }

    public function alerts(Request $request, Station $station): JsonResponse
    {
        Gate::authorize('view', $station);

        return response()->json([
            'data' => $station->loadAlerts()->latest('detected_at')->get(),
        ]);
    }

    public function acknowledgeAlert(Request $request, LoadAlert $alert): JsonResponse
    {
        Gate::authorize('update', $alert->station);

        if ($alert->alert_status === 'active') {
            $alert->update([
                'alert_status' => 'acknowledged',
                'acknowledged_at' => now(),
            ]);
        }

        return response()->json(['data' => $alert->refresh()]);
    }

    public function dismissAlert(Request $request, LoadAlert $alert): JsonResponse
    {
        Gate::authorize('update', $alert->station);

        if (in_array($alert->alert_status, ['active', 'acknowledged'], true)) {
            $alert->update(['alert_status' => 'dismissed']);
        }

        return response()->json(['data' => $alert->refresh()]);
    }

    public function energyReport(Request $request, Station $station): JsonResponse
    {
        Gate::authorize('view', $station);
        $validated = $request->validate(['days' => ['sometimes', Rule::in([7, 30, 90, '7', '30', '90'])]]);
        $days = (int) ($validated['days'] ?? 30);
        $readings = PowerUsage::query()
            ->whereIn('charger_id', $station->chargers()->select('charger_id'))
            ->where('recorded_at', '>=', now()->subDays($days))
            ->with('charger:charger_id,charger_name')
            ->orderBy('recorded_at')
            ->get();

        $minuteLoads = $readings->groupBy(fn (PowerUsage $usage) => $usage->recorded_at->format('Y-m-d H:i'))
            ->map(fn ($group) => round((float) $group->sum('power_kw'), 2));
        $trend = $readings->groupBy(fn (PowerUsage $usage) => $usage->recorded_at->format('Y-m-d'))
            ->map(function ($group, string $date): array {
                $loadsByMinute = $group->groupBy(fn (PowerUsage $usage) => $usage->recorded_at->format('Y-m-d H:i'))
                    ->map(fn ($minute) => (float) $minute->sum('power_kw'));
                return [
                    'date' => $date,
                    'energy_kwh' => round((float) $group->sum('energy_kwh'), 2),
                    'peak_demand_kw' => round((float) $loadsByMinute->max(), 2),
                ];
            })->values();

        $distribution = $readings->groupBy('charger_id')->map(function ($group): array {
            return [
                'charger_id' => $group->first()->charger_id,
                'charger_code' => $group->first()->charger?->code ?? 'Charger',
                'energy_kwh' => round((float) $group->sum('energy_kwh'), 2),
            ];
        })->values();

        return response()->json([
            'data' => [
                'days' => $days,
                'total_energy_kwh' => round((float) $readings->sum('energy_kwh'), 2),
                'peak_demand_kw' => round((float) $minuteLoads->max(), 2),
                'average_power_kw' => $minuteLoads->isEmpty() ? 0 : round((float) $minuteLoads->avg(), 2),
                'reading_count' => $readings->count(),
                'trend' => $trend,
                'distribution' => $distribution,
                'readings' => $readings->reverse()->values()->map(fn (PowerUsage $usage): array => [
                    'power_usage_id' => $usage->power_usage_id,
                    'charger_id' => $usage->charger_id,
                    'charger_code' => $usage->charger?->code ?? 'Charger',
                    'power_kw' => $usage->power_kw,
                    'energy_kwh' => $usage->energy_kwh,
                    'recorded_at' => $usage->recorded_at,
                ]),
            ],
        ]);
    }
}
