<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $session = $this->chargingSession;
        $charger = $session?->charger;
        $station = $charger?->station;

        return [
            'id' => $this->id,
            'transaction_id' => $this->transaction_id,
            'charging_session_id' => $this->charging_session_id,
            'payment_method_id' => $this->payment_method_id,
            'reference' => preg_replace('/^DEMO-/i', 'PAY-', $this->reference),
            'amount' => (float) $this->amount,
            'rate_per_kwh' => (float) $this->rate_per_kwh,
            'currency' => $this->currency,
            'payment_method' => $this->payment_method,
            'status' => $this->status === 'demo_paid' ? 'legacy_test' : $this->status,
            'payment_status' => $this->payment_status,
            'payment_date' => $this->payment_date,
            'gateway_reference' => $this->gateway_reference,
            'checkout_url' => null,
            'created_at' => $this->created_at,
            'session' => $session ? [
                'id' => $session->id,
                'energy_kwh' => $session->energy_kwh,
                'started_at' => $session->started_at,
                'ended_at' => $session->ended_at,
                'charger_code' => $charger?->code,
                'station_name' => $station?->name,
            ] : null,
        ];
    }
}
