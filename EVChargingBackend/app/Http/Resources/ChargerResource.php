<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChargerResource extends JsonResource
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
            'charger_id' => $this->charger_id,
            'station_id' => $this->station_id,
            'code' => $this->code,
            'charger_name' => $this->charger_name,
            'charger_type' => $this->charger_type,
            'connector_type' => $this->connector_type,
            'max_power_kw' => $this->max_power_kw,
            'is_active' => (bool) $this->is_active,
            'status' => $this->status,
            'priority' => $this->currentPriority?->priority_level ?? 'medium',
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
