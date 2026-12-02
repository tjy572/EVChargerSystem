<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class StationResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'station_id' => $this->station_id,
            'operator_id' => $this->operator_id,
            'name' => $this->name,
            'station_name' => $this->station_name,
            'location' => $this->location,
            'address' => $this->address,
            'max_capacity_kw' => (float) $this->max_capacity_kw,
            'station_type' => $this->station_type,
            'is_active' => (bool) $this->is_active,
            'charger_count' => $this->charger_count,
            'site_power_limit_kw' => $this->site_power_limit_kw === null ? null : (float) $this->site_power_limit_kw,
            'tariff_per_kwh' => (float) $this->tariff_per_kwh,
            'status' => $this->status,
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
