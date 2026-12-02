<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ChargerResource;
use App\Models\Charger;
use App\Models\Station;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ChargerController extends Controller
{
    private const CONNECTOR_TYPES = ['CCS2', 'Type 2', 'CHAdeMO', 'GB/T', 'Other'];

    private const STATUSES = ['available', 'charging', 'offline', 'maintenance'];

    private const PRIORITIES = ['high', 'medium', 'low'];

    public function index(Request $request, Station $station): AnonymousResourceCollection
    {
        Gate::authorize('view', $station);

        return ChargerResource::collection($station->chargers()->with('currentPriority')->latest()->paginate(50));
    }

    public function store(Request $request, Station $station): JsonResponse
    {
        Gate::authorize('update', $station);

        $validated = $request->validate([
            'code' => ['required', 'string', 'max:255', Rule::unique('charger', 'charger_name')->where('station_id', $station->id)],
            'connector_type' => ['required', Rule::in(self::CONNECTOR_TYPES)],
            'max_power_kw' => ['required', 'numeric', 'gt:0', 'max:500'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'charger_type' => ['sometimes', 'string', 'max:255'],
            'priority' => ['sometimes', Rule::in(self::PRIORITIES)],
        ]);

        $charger = DB::transaction(function () use ($station, $validated): Charger {
            $lockedStation = Station::query()->lockForUpdate()->findOrFail($station->id);

            if ($lockedStation->chargers()->count() >= $lockedStation->charger_count) {
                throw ValidationException::withMessages([
                    'capacity' => ['This station has reached its planned charger capacity. Increase its planned capacity before adding another charger.'],
                ]);
            }

            $priorityLevel = $validated['priority'] ?? 'medium';
            unset($validated['priority']);
            $validated['charger_type'] ??= (float) $validated['max_power_kw'] >= 50 ? 'DC' : 'AC';
            $validated['is_active'] = ! in_array($validated['status'] ?? 'available', ['offline', 'maintenance'], true);
            $charger = $lockedStation->chargers()->create($validated);
            $charger->chargingPriorities()->create([
                'priority_level' => $priorityLevel,
                'effective_from' => now(),
                'updated_at' => now(),
            ]);

            return $charger->load('currentPriority');
        });

        return ChargerResource::make($charger)->response()->setStatusCode(201);
    }

    public function show(Charger $charger): ChargerResource
    {
        Gate::authorize('view', $charger->station);

        return ChargerResource::make($charger->load('currentPriority'));
    }

    public function update(Request $request, Charger $charger): ChargerResource
    {
        Gate::authorize('update', $charger->station);

        $validated = $request->validate([
            'code' => [
                'sometimes', 'required', 'string', 'max:255',
                Rule::unique('charger', 'charger_name')->where('station_id', $charger->station_id)->ignore($charger->id, 'charger_id'),
            ],
            'connector_type' => ['sometimes', 'required', Rule::in(self::CONNECTOR_TYPES)],
            'max_power_kw' => ['sometimes', 'required', 'numeric', 'gt:0', 'max:500'],
            'status' => ['sometimes', Rule::in(self::STATUSES)],
            'charger_type' => ['sometimes', 'string', 'max:255'],
            'priority' => ['sometimes', Rule::in(self::PRIORITIES)],
        ]);

        if (isset($validated['status'])
            && $validated['status'] !== 'charging'
            && $charger->chargingSessions()
                ->where('session_status', 'active')
                ->whereNull('end_time')
                ->exists()) {
            throw ValidationException::withMessages([
                'status' => ['This charger has an active session. End the session before changing its status.'],
            ]);
        }

        $priorityLevel = $validated['priority'] ?? null;
        unset($validated['priority']);
        if (array_key_exists('status', $validated)) {
            $validated['is_active'] = ! in_array($validated['status'], ['offline', 'maintenance'], true);
        }

        $charger = DB::transaction(function () use ($charger, $validated, $priorityLevel): Charger {
            $lockedCharger = Charger::query()->lockForUpdate()->findOrFail($charger->id);
            $lockedCharger->update($validated);

            if ($priorityLevel !== null && $lockedCharger->currentPriority()->value('priority_level') !== $priorityLevel) {
                $lockedCharger->chargingPriorities()->create([
                    'priority_level' => $priorityLevel,
                    'effective_from' => now(),
                    'updated_at' => now(),
                ]);
            }

            return $lockedCharger->refresh()->load('currentPriority');
        });

        return ChargerResource::make($charger);
    }

    public function destroy(Charger $charger): JsonResponse
    {
        Gate::authorize('update', $charger->station);
        $charger->delete();

        return response()->json(['message' => 'Charger deleted successfully.']);
    }
}
