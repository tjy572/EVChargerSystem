<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DashboardSummaryResource;
use App\Models\Charger;
use App\Models\ChargingSession;
use App\Models\Station;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function summary(Request $request): DashboardSummaryResource
    {
        /** @var User $user */
        $user = $request->user();
        abort_unless(in_array($user->role, ['operator', 'super_admin'], true), 403);

        $stationQuery = Station::query();
        $this->scopeToUserStations($stationQuery, $user);

        $chargerQuery = Charger::query()->where('status', 'available')
            ->whereHas('station', function (Builder $query) use ($user): void {
                $this->scopeToUserStations($query, $user);
            });

        $sessionQuery = ChargingSession::query()
            ->whereHas('charger.station', function (Builder $query) use ($user): void {
                $this->scopeToUserStations($query, $user);
            });

        $todayStart = CarbonImmutable::today(config('app.timezone'));
        $tomorrowStart = $todayStart->addDay();

        $activeSessions = (clone $sessionQuery)
            ->where('session_status', 'active')
            ->whereNull('end_time')
            ->count();

        $energyToday = (clone $sessionQuery)
            ->where('start_time', '>=', $todayStart)
            ->where('start_time', '<', $tomorrowStart)
            ->sum('energy_consumed_kwh');

        return DashboardSummaryResource::make([
            'locations' => $stationQuery->count(),
            'available_chargers' => $chargerQuery->count(),
            'active_sessions' => $activeSessions,
            'energy_today_kwh' => $energyToday,
        ]);
    }

    /**
     * Restrict an entity query to stations assigned to an operator.
     *
     * @param  Builder<Station>  $query
     * @return Builder<Station>
     */
    private function scopeToUserStations(Builder $query, User $user): Builder
    {
        if ($user->role === 'operator') {
            $query->where('operator_id', $user->id);
        }

        return $query;
    }
}
