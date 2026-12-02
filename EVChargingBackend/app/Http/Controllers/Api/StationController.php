<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\StationResource;
use App\Models\Station;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class StationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        Gate::authorize('viewAny', Station::class);

        $stations = Station::query()
            ->when($request->user()->role !== 'super_admin', function ($query) use ($request): void {
                $query->where(function ($stationQuery) use ($request): void {
                    $stationQuery->whereNull('operator_id')
                        ->orWhere('operator_id', $request->user()->id);
                });
            })
            ->latest()
            ->paginate(20);

        return StationResource::collection($stations);
    }

    public function store(Request $request): JsonResponse
    {
        Gate::authorize('create', Station::class);

        $rules = [
            'name' => ['required_without:station_name', 'string', 'max:255'],
            'station_name' => ['required_without:name', 'string', 'max:255'],
            'location' => ['sometimes', 'string', 'max:255'],
            'address' => ['required', 'string', 'max:500'],
            'max_capacity_kw' => ['sometimes', 'numeric', 'min:0', 'max:100000'],
            'station_type' => ['sometimes', 'string', 'max:50'],
            'is_active' => ['sometimes', 'boolean'],
            'charger_count' => ['required', 'integer', 'min:1', 'max:500'],
            'site_power_limit_kw' => ['sometimes', 'nullable', 'numeric', 'gt:0', 'max:100000'],
            'tariff_per_kwh' => ['sometimes', 'numeric', 'min:0', 'max:1000'],
            'status' => ['sometimes', Rule::in(['active', 'inactive', 'maintenance'])],
        ];

        if ($request->user()->role === 'super_admin') {
            $rules['operator_id'] = ['sometimes', 'nullable', 'integer', Rule::exists('users', 'user_id')->where('role', 'operator')];
        }

        $validated = $request->validate($rules);

        $validated['name'] = $validated['station_name'] ?? $validated['name'];
        unset($validated['station_name']);
        $validated['location'] ??= mb_substr($validated['address'], 0, 255);
        $validated['station_type'] ??= 'General';
        $validated['max_capacity_kw'] ??= $validated['site_power_limit_kw'] ?? 0;
        $validated['site_power_limit_kw'] ??= $validated['max_capacity_kw'] > 0 ? $validated['max_capacity_kw'] : null;
        $validated['is_active'] ??= ($validated['status'] ?? 'active') !== 'inactive';

        if ($request->user()->role !== 'super_admin') {
            $validated['operator_id'] = $request->user()->id;
        }

        $station = Station::query()->create($validated);

        return StationResource::make($station)->response()->setStatusCode(201);
    }

    public function show(Station $station): StationResource
    {
        Gate::authorize('view', $station);

        return StationResource::make($station);
    }

    public function update(Request $request, Station $station): StationResource
    {
        Gate::authorize('update', $station);

        $rules = [
            'name' => ['sometimes', 'required_without:station_name', 'string', 'max:255'],
            'station_name' => ['sometimes', 'required_without:name', 'string', 'max:255'],
            'location' => ['sometimes', 'required', 'string', 'max:255'],
            'address' => ['sometimes', 'required', 'string', 'max:500'],
            'max_capacity_kw' => ['sometimes', 'numeric', 'min:0', 'max:100000'],
            'station_type' => ['sometimes', 'string', 'max:50'],
            'is_active' => ['sometimes', 'boolean'],
            'charger_count' => ['sometimes', 'required', 'integer', 'min:1', 'max:500'],
            'site_power_limit_kw' => ['sometimes', 'nullable', 'numeric', 'gt:0', 'max:100000'],
            'tariff_per_kwh' => ['sometimes', 'numeric', 'min:0', 'max:1000'],
            'status' => ['sometimes', Rule::in(['active', 'inactive', 'maintenance'])],
        ];

        if ($request->user()->role === 'super_admin') {
            $rules['operator_id'] = ['sometimes', 'nullable', 'integer', Rule::exists('users', 'user_id')->where('role', 'operator')];
        }

        $validated = $request->validate($rules);

        if (isset($validated['station_name'])) {
            $validated['name'] = $validated['station_name'];
            unset($validated['station_name']);
        }
        if (array_key_exists('max_capacity_kw', $validated) && ! array_key_exists('site_power_limit_kw', $validated)) {
            $validated['site_power_limit_kw'] = $validated['max_capacity_kw'] > 0 ? $validated['max_capacity_kw'] : null;
        } elseif (array_key_exists('site_power_limit_kw', $validated)) {
            $validated['max_capacity_kw'] = $validated['site_power_limit_kw'] ?? 0;
        }
        if (array_key_exists('is_active', $validated) && ! array_key_exists('status', $validated)) {
            $validated['status'] = $validated['is_active'] ? 'active' : 'inactive';
        } elseif (array_key_exists('status', $validated)) {
            $validated['is_active'] = $validated['status'] !== 'inactive';
        }

        DB::transaction(function () use ($station, $validated): void {
            $lockedStation = Station::query()->lockForUpdate()->findOrFail($station->id);
            $configuredChargerCount = $lockedStation->chargers()->count();

            if (isset($validated['charger_count']) && $validated['charger_count'] < $configuredChargerCount) {
                throw ValidationException::withMessages([
                    'charger_count' => ["Planned capacity cannot be lower than the {$configuredChargerCount} chargers already registered."],
                ]);
            }

            $lockedStation->update($validated);
        });

        return StationResource::make($station->refresh());
    }

    public function destroy(Station $station): JsonResponse
    {
        Gate::authorize('delete', $station);
        $station->delete();

        return response()->json(['message' => 'Station deleted successfully.']);
    }
}
