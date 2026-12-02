<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ChargingSessionResource;
use App\Models\Charger;
use App\Models\ChargingSession;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class ChargingSessionController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(in_array($user->role, ['operator', 'super_admin'], true), 403);

        $query = ChargingSession::query()
            ->with(['charger.station'])
            ->withExists(['payment as payment_exists' => fn ($query) => $query->whereIn('payment_status', ['successful', 'refunded'])])
            ->whereHas('charger.station', function (Builder $stationQuery) use ($user): void {
                if ($user->role === 'operator') {
                    $stationQuery->where('operator_id', $user->id);
                }
            });

        $status = $request->query('status');
        if (in_array($status, ['active', 'completed'], true)) {
            $query->where('session_status', $status);
        }

        return ChargingSessionResource::collection(
            $query->orderByDesc('start_time')->paginate(50)->withQueryString()
        );
    }

    public function store(Request $request, Charger $charger): JsonResponse
    {
        Gate::authorize('update', $charger->station);

        $session = DB::transaction(function () use ($charger, $request): ChargingSession {
            $lockedCharger = Charger::query()->lockForUpdate()->findOrFail($charger->id);

            if (in_array($lockedCharger->status, ['offline', 'maintenance'], true)) {
                throw ValidationException::withMessages([
                    'charger' => ['A session cannot start while this charger is offline or under maintenance.'],
                ]);
            }

            $hasActiveSession = $lockedCharger->chargingSessions()
                ->where('session_status', 'active')
                ->whereNull('end_time')
                ->exists();

            if ($hasActiveSession) {
                throw ValidationException::withMessages([
                    'charger' => ['This charger already has an active session.'],
                ]);
            }

            $session = $lockedCharger->chargingSessions()->create([
                'user_id' => $request->user()->id,
                'started_at' => now(),
                'energy_kwh' => 0,
                'status' => 'active',
            ]);

            if ($lockedCharger->status !== 'charging') {
                $lockedCharger->update(['status' => 'charging']);
            }

            return $session;
        });

        return ChargingSessionResource::make($session->load('charger.station'))
            ->response()
            ->setStatusCode(201);
    }

    public function end(Request $request, ChargingSession $session): ChargingSessionResource
    {
        Gate::authorize('update', $session->charger->station);

        $validated = $request->validate([
            'energy_kwh' => ['required', 'numeric', 'min:0', 'max:100000'],
        ]);

        $completedSession = DB::transaction(function () use ($session, $validated): ChargingSession {
            $lockedSession = ChargingSession::query()->lockForUpdate()->findOrFail($session->id);

            if ($lockedSession->status !== 'active' || $lockedSession->ended_at !== null) {
                throw ValidationException::withMessages([
                    'session' => ['This session is no longer active.'],
                ]);
            }

            $lockedSession->update([
                'ended_at' => now(),
                'energy_kwh' => $validated['energy_kwh'],
                'total_amount' => round((float) $validated['energy_kwh'] * (float) $lockedSession->charger->station->tariff_per_kwh, 2),
                'status' => 'completed',
            ]);

            $lockedCharger = Charger::query()->lockForUpdate()->findOrFail($lockedSession->charger_id);
            if ($lockedCharger->status === 'charging') {
                $lockedCharger->update(['status' => 'available']);
            }

            return $lockedSession->load('charger.station');
        });

        return ChargingSessionResource::make($completedSession);
    }
}
