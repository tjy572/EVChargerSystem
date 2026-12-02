<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RefundResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $payment = $this->payment;
        $session = $payment?->chargingSession;
        $charger = $session?->charger;
        $station = $charger?->station;

        return [
            'id' => $this->id,
            'refund_id' => $this->refund_id,
            'transaction_id' => $this->transaction_id,
            'payment_id' => $this->payment_id,
            'refund_amount' => (float) $this->refund_amount,
            'amount' => (float) $this->amount,
            'refund_reason' => $this->refund_reason,
            'reason' => $this->reason,
            'remarks' => $this->remarks,
            'status' => $this->status === 'demo_refunded' ? 'legacy_test' : (in_array($this->status, ['pending', 'processing', 'processed', 'failed'], true) ? $this->status : 'pending'),
            'refund_status' => $this->refund_status,
            'request_date' => $this->request_date,
            'processed_date' => $this->processed_date,
            'created_at' => $this->created_at,
            'payment' => $payment ? [
                'reference' => preg_replace('/^DEMO-/i', 'PAY-', $payment->reference),
                'amount' => (float) $payment->amount,
                'payment_method' => $payment->payment_method,
                'station_name' => $station?->name,
                'charger_code' => $charger?->code,
                'session_id' => $session?->id,
            ] : null,
        ];
    }
}
