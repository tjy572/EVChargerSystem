<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ChargingSessionResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $charger = $this->charger;
        $station = $charger?->station;

        return [
            'id' => $this->id,
            'charging_session_id' => $this->charging_session_id,
            'user_id' => $this->user_id,
            'charger_id' => $this->charger_id,
            'start_time' => $this->start_time,
            'end_time' => $this->end_time,
            'energy_consumed_kwh' => $this->energy_consumed_kwh,
            'session_status' => $this->session_status,
            'total_amount' => (float) $this->total_amount,
            'status' => $this->status,
            'started_at' => $this->started_at,
            'ended_at' => $this->ended_at,
            'energy_kwh' => $this->energy_kwh,
            'has_payment' => (bool) $this->payment_exists,
            'charger' => $charger ? [
                'id' => $charger->id,
                'code' => $charger->code,
                'connector_type' => $charger->connector_type,
            ] : null,
            'station' => $station ? [
                'id' => $station->id,
                'name' => $station->name,
                'address' => $station->address,
                'tariff_per_kwh' => (float) $station->tariff_per_kwh,
            ] : null,
        ];
    }
}
