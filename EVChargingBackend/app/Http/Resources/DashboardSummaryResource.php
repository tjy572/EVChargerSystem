<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DashboardSummaryResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'locations' => (int) $this->resource['locations'],
            'available_chargers' => (int) $this->resource['available_chargers'],
            'active_sessions' => (int) $this->resource['active_sessions'],
            'energy_today_kwh' => (float) $this->resource['energy_today_kwh'],
        ];
    }
}
